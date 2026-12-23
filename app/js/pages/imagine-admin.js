/* «تخيّل» — the team's page for «تخيّل مع ابتكر» (docs/superpowers/plans/2026-12-23-imagine.md phase 3; decision 2: a page in the
   side menu). Not a block: IBPages.register('imagine'). On IBImagineData (the RPCs of 0291 and the private bucket «imagine») and
   IBImagineRules (the pure rules). Four tabs:
   - «اللوكات»: the ready-made rooms — the picture (uploaded; made with the AI tool chosen in «الإعدادات», decision 8), the room type,
     the styles and colours, and 1–5 pieces from the site's mirror (search by name / SKU / id) each with a dot on the picture;
     draft / published, delete, the order (the grip). A published look needs a picture, a room and one piece (lookIssues).
   - «القوائم»: the room types, styles, colours and budget ranges the public page asks — add / edit / delete / order; a value a look
     uses is not deleted; «رجّع الافتراضي».
   - «الإعدادات»: the page on / off, its link («نسخ» · واتساب · «افتح صفحة تخيّل»), who edits (the admin — roles × levels), the AI
     image tool from the tools the system already links (IBImageTools — nothing is linked here, no key).
   - «الإحصائيات»: the anonymous counters (opens, rooms, styles, colours, budgets, looks, pieces) of the last 7 / 30 / 90 days.
   The page itself is the editors' (imagine_can_edit — the menu hides it from the others). No customer data anywhere. */
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Icon, Button } = U;
  const D = () => window.IBImagineData;
  const RL = () => window.IBImagineRules;
  const st = { tab: 'looks', rows: null, loading: false, err: '', set: null, setErr: '', f: 'all', room: 'all', q: '', days: 30, stats: null, statsErr: '', statsDays: null, tools: null, busy: {} };
  const R = () => { if (window.IBPages.current === 'imagine') window.IBPages.render('imagine'); };
  const money = (n) => (n == null ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(n)) + ' ج.م');
  const cfg = () => (st.set || {});
  const nameIn = (kind, v) => { const x = (cfg()[kind] || []).find((o) => o.v === v); return x ? x.ar : v; };
  const thumbs = new Map(); // image_path → signed url
  function thumb(path, cls) {
    const img = h('img', { class: cls || 'ima-thumb', alt: '', loading: 'lazy' });
    if (!path) return h('span', { class: (cls || 'ima-thumb') + ' empty', 'aria-hidden': 'true' }, Icon('image', 'sm'));
    const put = (u) => { if (u) img.src = u; };
    if (thumbs.has(path)) put(thumbs.get(path)); else D().sign(path).then((u) => { if (u) { thumbs.set(path, u); put(u); } });
    return img;
  }

  async function load() {
    if (st.loading || !D()) return; st.loading = true; st.err = ''; R();
    const [s, l] = await Promise.all([D().settings(), D().looks()]);
    st.loading = false;
    st.set = s.ok ? s.settings : null; st.setErr = s.ok ? '' : s.message;
    st.rows = l.ok ? l.rows : []; st.err = l.ok ? '' : l.message;
    if (l.ok) D().products(l.rows.flatMap((r) => (r.items || []).map((x) => x.id))).then(R);
    R();
  }

  // ---------------------------------------------------------------- the look editor
  function editLook(row) {
    if (!st.set) return K.toast('بنحمّل الإعدادات — ثواني', 'error');
    const d = row ? JSON.parse(JSON.stringify({ id: row.id, title: row.title || '', title_en: row.title_en || '', descr: row.descr || '', room: row.room || '', styles: row.styles || [], colors: row.colors || [], image_path: row.image_path || null, items: row.items || [], status: row.status || 'draft' }))
      : { title: '', title_en: '', descr: '', room: '', styles: [], colors: [], image_path: null, items: [], status: 'draft' };
    const seen = row ? row.updated_at : null; const firstPath = d.image_path;
    let placing = null; let fresh = null; let saving = false;
    const P = () => D();
    D().products(d.items.map((x) => x.id)).then(() => { paintPieces(); paintDots(); });

    // the picture with its dots — a click while «حدد مكانها» is on puts the piece's dot there
    const img = h('img', { class: 'ima-ed-img', alt: 'صورة الغرفة' });
    const dots = h('div', { class: 'ima-dots' });
    const empty = h('div', { class: 'ima-ed-empty' }, Icon('image'), h('b', null, 'لسه مفيش صورة'), h('span', { class: 't-small sub' }, 'صورة غرفة واقعية متولّدة بالذكاء الاصطناعي — كاميرا بعيدة و5 قطع بالكتير'));
    const frame = h('span', { class: 'ima-ed-frame' }, img, dots); // the dots in % of the picture itself (the frame is its box)
    const pic = h('div', { class: 'ima-ed-pic', 'data-ima-pic': '' }, empty, frame);
    const file = h('input', { type: 'file', id: 'ima-file', class: 'sr-file', accept: 'image/jpeg,image/png,image/webp', onChange: () => { const f = file.files && file.files[0]; file.value = ''; if (f) up(f); } });
    const upBtn = h('label', { class: 'btn', for: 'ima-file', 'data-ima-upload': '' }, Icon('upload', 'sm'), h('span', null, d.image_path ? 'غيّر الصورة' : 'ارفع صورة'), file);
    const tip = h('p', { class: 't-small sub ima-tip', 'aria-live': 'polite' });
    async function up(f) {
      upBtn.classList.add('is-busy');
      const x = await P().upload(f); upBtn.classList.remove('is-busy');
      if (!x.ok) return K.toast(x.message, 'error');
      putPath(x.path);
    }
    // a new picture on the look (uploaded or made): the one before it this visit is dropped, «حفظ» keeps the new one
    function putPath(path) { if (fresh) P().drop(fresh); fresh = path; d.image_path = path; upBtn.querySelector('span').textContent = 'غيّر الصورة'; paintPic(); }
    // decision 12: «ولّد صورة الغرفة» — the tool of «الإعدادات», its price before «ولّد» (paid), the pieces' photos as references
    let pendingRun = null;
    const genTxt = h('span', null, 'ولّد صورة الغرفة');
    const genBtn = Button({ icon: 'sparkle', label: genTxt, attrs: { 'data-ima-gen': '' }, onClick: () => (pendingRun ? fetchRun() : genPopup()) });
    const genLabel = (t) => { genTxt.textContent = t; };
    async function fetchRun(pop) {
      genBtn.classList.add('is-busy'); const x = await P().roomFetch(pendingRun); genBtn.classList.remove('is-busy');
      if (!x.ok) { if (x.reason === 'closed' || x.reason === 'not_found') { pendingRun = null; genLabel('ولّد صورة الغرفة'); } return K.toast(x.message, 'error'); }
      if (x.pending) return K.toast('لسه بتتعمل — جرّب كمان شوية', 'info');
      pendingRun = null; genLabel('ولّد صورة الغرفة'); putPath(x.path); if (pop) pop.close(); K.toast('صورة الغرفة جت — راجعها وحط أماكن القطع', 'success');
    }
    function genPopup() {
      const ai = (st.set && st.set.ai) || {}; const IT = window.IBImageTools;
      if (!ai.tool) return K.toast('اختار أداة الصور والموديل من تاب «الإعدادات» الأول.', 'error');
      if (!d.room) return K.toast('اختار نوع الغرفة الأول — الصورة بتتعمل على أساسه', 'error');
      const tool = IT && IT.tool(ai.tool); const mo = IT && ai.model ? IT.model(ai.tool, ai.model) : null;
      const q = { room: d.room, styles: d.styles, colors: d.colors, items: d.items.map((x) => x.id), notes: '', ref: null };
      const price = h('p', { class: 'ima-gen-price', 'data-ima-gen-price': '', 'aria-live': 'polite' }, 'بنسأل الأداة عن السعر…');
      const note = U.Textarea({ id: 'ima-gen-notes', label: 'وصف إضافي (اختياري)', maxlength: 500, rows: 3, placeholder: 'مثلًا: شباك كبير على الشمال، أرضية خشب فاتح', onInput: (v) => { q.notes = v; } });
      const base = d.image_path ? K.Switch({ id: 'ima-gen-base', label: 'استخدم الصورة الحالية كأساس', help: 'نفس الأوضة والزاوية — بيتغيّر اللي في الوصف بس', checked: false, onChange: (v) => { q.ref = v ? d.image_path : null; ask(); } }) : null;
      const err = h('div', { 'aria-live': 'polite' }); let quote = null; let going = false;
      const go = Button({ type: 'primary', icon: 'sparkle', label: 'ولّد', disabled: true, attrs: { 'data-ima-gen-go': '' }, onClick: run });
      const pop = U.Modal({ title: 'ولّد صورة الغرفة', body: h('div', { class: 'ima-gen' },
        U.InlineNote({ children: 'بيتعمل بـ «' + (tool ? tool.short : ai.tool) + '»' + (mo ? ' — ' + mo.name : '') + ' (تاب «الإعدادات»). ' + (q.items.length ? 'صور القطع اللي في اللوك (' + q.items.length + ') بتتبعت معاه عشان تظهر في الأوضة. ' : '') + 'التوليد بيتحسب على رصيد الأداة.' }),
        note, base, price, err) });
      pop.el.classList.add('ima-gen-modal');
      pop.setFooter(Button({ label: 'إلغاء', onClick: () => pop.close() }), go);
      async function ask() {
        quote = null; go.disabled = true; price.textContent = 'بنسأل الأداة عن السعر…';
        const x = await P().roomQuote(q); if (!pop.el.isConnected) return;
        if (!x.ok) { price.textContent = ''; err.replaceChildren(U.InlineNote({ kind: 'error', children: x.message })); return; }
        err.replaceChildren(); quote = x; price.replaceChildren(h('b', null, 'التكلفة: '), x.text || '—', x.cap != null ? h('span', { class: 't-small sub' }, ' · المصروف الشهر ده ' + (x.used || 0) + ' من ' + x.cap) : null);
        go.disabled = false;
      }
      async function run() {
        if (going || !quote) return; going = true; go.disabled = true; go.classList.add('is-busy'); err.replaceChildren();
        const x = await P().roomMake(q); going = false; go.classList.remove('is-busy');
        if (!x.ok) { go.disabled = false; err.replaceChildren(U.InlineNote({ kind: 'error', children: x.message })); return; }
        if (x.pending) { pendingRun = x.runId; genLabel('هات الصورة اللي بتتعمل'); go.disabled = true;
          err.replaceChildren(U.InlineNote({ kind: 'info', children: 'الأداة لسه بتعمل الصورة — دوس «هات الصورة» كمان شوية.', action: Button({ size: 'sm', icon: 'refresh', label: 'هات الصورة', attrs: { 'data-ima-gen-fetch': '' }, onClick: () => fetchRun(pop) }) })); return; }
        putPath(x.path); pop.close(); K.toast('صورة الغرفة اتولّدت — راجعها وحط أماكن القطع', 'success');
      }
      ask();
    }
    function paintPic() {
      empty.hidden = !!d.image_path; frame.hidden = !d.image_path;
      if (d.image_path) { const u = thumbs.get(d.image_path); if (u) img.src = u; else P().sign(d.image_path).then((s) => { if (s) { thumbs.set(d.image_path, s); img.src = s; } }); }
      pic.classList.toggle('placing', !!placing);
      tip.textContent = placing ? 'دوس على مكان القطعة على الصورة' : d.image_path ? 'النقط بالأرقام = أماكن القطع اللي العميل هيدوس عليها' : '';
      paintDots();
    }
    function paintDots() {
      dots.replaceChildren(...d.items.map((it, i) => (it.x == null ? null : h('span', { class: 'ima-dot' + (placing === it.id ? ' on' : ''), style: 'left:' + it.x + '%;top:' + it.y + '%', 'aria-hidden': 'true' }, String(i + 1)))).filter(Boolean));
    }
    pic.addEventListener('click', (e) => {
      if (!placing || !d.image_path) return; const b = img.getBoundingClientRect(); const p = RL().dotOf(e.clientX - b.left, e.clientY - b.top, b.width, b.height); if (!p) return;
      const it = d.items.find((x) => x.id === placing); if (it) Object.assign(it, p); placing = null; paintPic(); paintPieces();
    });

    // the fields
    const chipsOf = (kind, key) => h('div', { class: 'chips ima-chips', role: 'group', 'aria-label': kind === 'styles' ? 'الستايل' : 'الألوان' }, (cfg()[kind] || []).map((o) => {
      const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(d[key].includes(o.v)), 'data-ima-opt': kind + ':' + o.v,
        onClick: () => { const on = d[key].includes(o.v); d[key] = on ? d[key].filter((x) => x !== o.v) : d[key].concat(o.v); b.setAttribute('aria-pressed', String(!on)); } },
      kind === 'colors' && Array.isArray(o.sw) ? h('span', { class: 'ima-sw', 'aria-hidden': 'true' }, o.sw.map((c) => h('i', { style: 'background:' + c }))) : null, h('span', null, o.ar));
      return b;
    }));
    const statusBox = h('div');
    const paintStatus = () => statusBox.replaceChildren(K.Radios({ label: 'الحالة', name: 'ima-status', value: d.status, options: [{ value: 'draft', label: 'مسودة', hint: 'مش ظاهر للعملاء' }, { value: 'pub', label: 'منشور', hint: 'ظاهر في صفحة تخيّل' }], onChange: (v) => { d.status = v; paintStatus(); } }));
    paintStatus();
    const fields = h('div', { class: 'ima-ed-fields' },
      U.TextInput({ id: 'ima-title', label: 'العنوان', required: true, maxlength: 80, value: d.title, onInput: (v) => { d.title = v; } }),
      U.TextInput({ id: 'ima-title-en', label: 'العنوان بالإنجليزي (اختياري)', maxlength: 80, dir: 'ltr', value: d.title_en, onInput: (v) => { d.title_en = v; } }),
      U.Textarea({ id: 'ima-descr', label: 'وصف قصير (اختياري)', maxlength: 600, rows: 2, value: d.descr, onInput: (v) => { d.descr = v; } }),
      U.Select({ id: 'ima-room', label: 'نوع الغرفة', value: d.room, placeholder: 'اختار نوع الغرفة', search: false, options: (cfg().rooms || []).map((o) => ({ value: o.v, label: o.ar })), onChange: (v) => { d.room = v; } }),
      h('div', { class: 'field' }, h('span', { class: 't-label' }, 'الستايل'), chipsOf('styles', 'styles')),
      h('div', { class: 'field' }, h('span', { class: 't-label' }, 'الألوان'), chipsOf('colors', 'colors')),
      statusBox);

    // the pieces: search the mirror, 5 at most, each with its dot
    const results = h('div', { class: 'ima-results', 'data-ima-results': '' });
    const pieces = h('ol', { class: 'ima-pieces', 'data-ima-pieces': '' });
    let qt = 0;
    const search = U.TextInput({ id: 'ima-pq', label: 'ضيف قطعة', placeholder: 'اسم المنتج أو الـ SKU أو رقمه على الموقع', onInput: (v) => { clearTimeout(qt); qt = setTimeout(() => find(v), 300); } });
    async function find(q) {
      if (String(q).trim().length < 2) { results.replaceChildren(); return; }
      results.replaceChildren(h('p', { class: 't-small sub' }, 'بندوّر…'));
      const list = await P().findProducts(q);
      results.replaceChildren(...(list.length ? list.map((p) => {
        const taken = d.items.some((x) => x.id === p.id); const full = d.items.length >= RL().MAX_ITEMS;
        return h('button', { type: 'button', class: 'ima-res', disabled: taken || full, 'data-ima-add': p.id, onClick: () => { d.items.push({ id: p.id }); results.replaceChildren(); const inp = document.getElementById('ima-pq'); if (inp) inp.value = ''; placing = d.image_path ? p.id : null; paintPieces(); paintPic(); } },
          p.image ? h('img', { src: p.image, alt: '', loading: 'lazy' }) : h('span', { class: 'ima-thumb empty' }, Icon('image', 'sm')),
          h('span', { class: 'ima-res-t' }, h('b', null, p.name || ('#' + p.id)), h('small', { class: 't-small sub', dir: 'ltr' }, '#' + p.id + (p.sku ? ' · ' + p.sku : ''))),
          h('span', { class: 't-small' }, taken ? 'متضافة' : full ? '5 بالكتير' : p.live ? money(p.price) : 'مش منشور'));
      }) : [h('p', { class: 't-small sub' }, 'مالقيناش منتج بالكلام ده.')]));
    }
    function paintPieces() {
      pieces.replaceChildren(...d.items.map((it, i) => {
        const p = P().productOf(it.id);
        return h('li', { class: 'ima-piece', 'data-ima-piece': it.id },
          h('span', { class: 'ima-n' }, String(i + 1)),
          p && p.image ? h('img', { src: p.image, alt: '', loading: 'lazy' }) : h('span', { class: 'ima-thumb empty' }, Icon('image', 'sm')),
          h('span', { class: 'ima-res-t' }, h('b', null, p ? p.name : 'منتج #' + it.id), h('small', { class: 't-small sub' }, p ? (p.live ? money(p.price) : 'مش منشور على الموقع — مش هيظهر للعميل') : 'مش في مرآة المنتجات'), it.x == null ? h('small', { class: 't-small ima-warn' }, 'من غير مكان على الصورة') : null),
          Button({ size: 'sm', type: placing === it.id ? 'primary' : 'default', icon: 'eye', label: placing === it.id ? 'دوس على الصورة' : 'حدد مكانها', disabled: !d.image_path, attrs: { 'data-ima-place': it.id }, onClick: () => { placing = placing === it.id ? null : it.id; paintPic(); paintPieces(); } }),
          U.IconButton({ icon: 'close', label: 'شيل القطعة', attrs: { 'data-ima-drop': it.id }, onClick: () => { d.items = d.items.filter((x) => x.id !== it.id); if (placing === it.id) placing = null; paintPieces(); paintPic(); } }));
      }));
      search.hidden = d.items.length >= RL().MAX_ITEMS;
      count.textContent = 'القطع (' + d.items.length + ' من ' + RL().MAX_ITEMS + ')';
    }
    const count = h('h3', { class: 't-h6' });
    const errBox = h('div', { 'aria-live': 'polite' });
    const body = h('div', { class: 'ima-ed' }, h('div', { class: 'ima-ed-side' }, pic, h('div', { class: 'row ima-ed-picbar' }, upBtn, genBtn), tip), fields,
      h('div', { class: 'ima-ed-items' }, count, pieces, search, results), errBox);
    let saved = false;
    const m = U.Modal({ title: row ? 'تعديل اللوك' : 'لوك جديد', body, onClose: () => { if (fresh && !saved) P().drop(fresh); } });
    m.el.classList.add('ima-modal');
    m.setFooter(row ? Button({ type: 'danger', icon: 'trash', label: 'مسح', attrs: { 'data-ima-del': row.id }, onClick: () => askDelete(row, m) }) : null,
      Button({ label: 'إلغاء', onClick: () => m.close() }),
      Button({ type: 'primary', icon: 'check', label: 'حفظ', attrs: { 'data-ima-save': '' }, onClick: save }));
    paintPic(); paintPieces();
    function showErr(t) { errBox.replaceChildren(t ? U.InlineNote({ kind: 'error', children: t }) : ''); }
    async function save() {
      if (saving) return; showErr('');
      if (!String(d.title).trim()) return showErr('اكتب عنوان اللوك.');
      if (d.status === 'pub') { const miss = RL().lookIssues(d); if (miss.length) return showErr('عشان اللوك يتنشر ناقص: ' + miss.join('، ') + ' — أو احفظه مسودة.'); }
      saving = true; const x = await P().save(d, seen); saving = false;
      if (!x.ok) { if (x.reason === 'stale') { K.toast(x.message, 'error'); m.close(); load(); return; } return showErr(x.message); }
      saved = true; if (firstPath && firstPath !== d.image_path) P().drop(firstPath); fresh = null;
      K.toast(d.status === 'pub' ? 'اتحفظ واتنشر في صفحة تخيّل' : 'اتحفظ مسودة', 'success'); m.close(); load();
    }
    return m;
  }
  function askDelete(row, modal) {
    K.confirm({ title: 'تمسح اللوك «' + row.title + '»؟', text: 'هيختفي من صفحة تخيّل وصورته هتتمسح — مفيش رجوع.', okLabel: 'امسح', okType: 'danger',
      onOk: async () => { const x = await D().remove(row.id); if (!x.ok) return K.toast(x.message, 'error'); if (modal) modal.close(); K.toast('اللوك اتمسح', 'success'); load(); } });
  }

  // ---------------------------------------------------------------- tabs
  function looksTab() {
    if (st.rows === null) { if (!st.loading) setTimeout(load); return [K.Empty('بنحمّل اللوكات…', '')]; }
    if (st.err) return [U.InlineNote({ kind: 'error', children: st.err, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: load }) })];
    const q = st.q.trim().toLowerCase();
    const base = st.rows.filter((r) => (st.room === 'all' || r.room === st.room) && (!q || ((r.title || '') + ' ' + (r.title_en || '')).toLowerCase().includes(q)));
    const rows = base.filter((r) => st.f === 'all' || r.status === st.f);
    const F = [['all', 'الكل'], ['pub', 'منشور'], ['draft', 'مسودة']];
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'حالة اللوك' }, F.map(([id, l]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(st.f === id), 'data-ima-f': id, onClick: () => { st.f = id; R(); } },
      l, h('span', { class: 'cnt' }, String(id === 'all' ? base.length : base.filter((r) => r.status === id).length)))));
    const roomSel = U.Select({ id: 'ima-room-f', label: 'نوع الغرفة', value: st.room, search: false, options: [{ value: 'all', label: 'كل الغرف' }].concat((cfg().rooms || []).map((o) => ({ value: o.v, label: o.ar }))), onChange: (v) => { st.room = v; R(); } });
    const search = U.TextInput({ id: 'ima-q', label: 'بحث', placeholder: 'عنوان اللوك', value: st.q, onInput: (v) => { st.q = v; R(); } });
    const sortable = st.f === 'all' && st.room === 'all' && !q && rows.length > 1;
    const list = rows.length ? h('ul', { class: 'ima-list', 'data-ima-list': '' }, rows.map((r) => {
      const total = (r.items || []).reduce((s, it) => { const p = D().productOf(it.id); return s + (p && p.price ? p.price : 0); }, 0);
      const miss = r.status === 'draft' ? RL().lookIssues(r) : [];
      return h('li', { class: 'ima-row', 'data-ima-row': r.id },
        sortable ? K.Grip(r.title) : null,
        thumb(r.image_path),
        h('div', { class: 'ima-row-t' }, h('button', { type: 'button', class: 'ima-ttl', 'data-ima-open': r.id, onClick: () => editLook(r) }, r.title),
          h('span', { class: 't-small sub' }, [r.room ? nameIn('rooms', r.room) : 'من غير نوع غرفة', (r.items || []).length + ' قطع', total ? money(total) : null].filter(Boolean).join(' · ')),
          miss.length ? h('small', { class: 't-small ima-warn' }, 'ناقص للنشر: ' + miss.join('، ')) : null),
        r.status === 'pub' ? K.Tag('success', 'منشور', 'check') : K.Tag('neutral', 'مسودة'),
        Button({ size: 'sm', type: 'text', icon: 'edit', label: 'تعديل', onClick: () => editLook(r) }));
    })) : K.Empty('مفيش لوكات هنا', st.rows.length ? 'جرّب حالة أو غرفة تانية.' : 'ابدأ بـ «لوك جديد»: ارفع صورة الغرفة وحدد قطعها من منتجات الموقع.',
      st.rows.length ? null : Button({ type: 'primary', icon: 'plus', label: 'لوك جديد', onClick: () => editLook(null) }));
    if (sortable) K.sortableRows(list, 'data-ima-row', async (ids) => { const x = await D().order(ids); if (!x.ok) { K.toast(x.message, 'error'); load(); return; } const at = new Map(ids.map((id, i) => [id, i])); st.rows.sort((a, b) => (at.get(a.id) ?? 1e9) - (at.get(b.id) ?? 1e9)); K.toast('الترتيب اتحفظ', 'success'); });
    return [h('div', { class: 'ima-tools' }, chips, h('div', { class: 'row cols2' }, roomSel, search)),
      K.Section('اللوكات', [list, sortable ? h('p', { class: 't-small sub' }, 'اسحب من النقط الست عشان ترتّب — نفس الترتيب في صفحة تخيّل لما التطابق يتساوى.') : null], null,
        { sub: 'الغرف الجاهزة اللي العميل بيشوفها — كل لوك بصورته وقطعه (5 بالكتير)', th: false, cols: false })];
  }

  // the lists: add / edit / delete / order, a value in use kept
  const LIST_T = { rooms: ['أنواع الغرف', 'نوع غرفة'], styles: ['الستايلات', 'ستايل'], colors: ['الألوان', 'لون'], budgets: ['نطاقات الميزانية', 'نطاق'] };
  async function writeList(kind, list, said) {
    const e = RL().listError(kind, list); if (e) { K.toast(e, 'error'); return false; }
    if (st.busy[kind]) return false; st.busy[kind] = true;
    const x = await D().settingsSet({ [kind]: list }); st.busy[kind] = false;
    if (!x.ok) { K.toast(x.message, 'error'); return false; }
    st.set = x.settings; K.toast(said, 'success'); R(); return true;
  }
  function itemForm(kind, item) {
    const list = cfg()[kind] || []; const isNew = !item;
    const v0 = item || {}; const sw = Array.isArray(v0.sw) ? v0.sw : [];
    K.form({ title: (isNew ? 'إضافة ' : 'تعديل ') + LIST_T[kind][1], submitLabel: 'حفظ', values: { ar: v0.ar || '', en: v0.en || '', min: v0.min == null ? '' : String(v0.min), max: v0.max == null ? '' : String(v0.max), sw1: sw[0] || '#D9CBB3', sw2: sw[1] || '#A86B43', sw3: sw[2] || '#6E4A30' },
      fields: (f, e, set) => [K.two(K.field.text('ar', 'الاسم بالعربي', f, e, set, { required: true, maxlength: 40 }), K.field.text('en', 'الاسم بالإنجليزي', f, e, set, { maxlength: 40, dir: 'ltr' })),
        kind === 'budgets' ? K.two(K.field.text('min', 'من (ج.م)', f, e, set, { required: true, inputmode: 'numeric', dir: 'ltr' }), K.field.text('max', 'لحد (ج.م)', f, e, set, { inputmode: 'numeric', dir: 'ltr', help: 'سيبه فاضي = «فيما فوق» (لآخر نطاق بس)' })) : null,
        kind === 'colors' ? h('div', { class: 'row cols3' }, ['sw1', 'sw2', 'sw3'].map((k, i) => U.FieldShell({ id: 'ima-' + k, label: 'درجة ' + (i + 1) }, h('input', { type: 'color', id: 'ima-' + k, class: 'input ima-color', value: f[k], onInput: (ev) => set(k, ev.target.value) })))) : null],
      validate: (f) => {
        const next = buildItem(f); const all = isNew ? list.concat(next) : list.map((x) => (x.v === item.v ? next : x));
        const er = RL().listError(kind, all); return er ? { ar: er } : null;
      },
      submit: (f) => { const next = buildItem(f); writeList(kind, isNew ? list.concat(next) : list.map((x) => (x.v === item.v ? next : x)), isNew ? 'اتضاف' : 'اتعدّل'); } });
    function buildItem(f) {
      const out = { v: item ? item.v : RL().slugOf(f.en, f.ar, list.map((x) => x.v)), ar: String(f.ar).trim(), en: String(f.en || '').trim() };
      if (kind === 'colors') out.sw = [f.sw1, f.sw2, f.sw3].map((c) => String(c).toUpperCase());
      if (kind === 'budgets') { out.min = Number(String(f.min).replace(/[^\d.]/g, '')) || 0; const mx = String(f.max).replace(/[^\d.]/g, ''); out.max = mx === '' ? null : Number(mx); }
      return out;
    }
  }
  function listSection(kind) {
    const list = cfg()[kind] || []; const def = ((cfg().defaults || {})[kind]) || [];
    const custom = JSON.stringify(list) !== JSON.stringify(def);
    const wrap = h('ul', { class: 'ima-opts', 'data-ima-opts': kind }, list.map((o) => {
      const used = RL().usedBy(kind, o.v, st.rows || []);
      return h('li', { class: 'ima-opt', 'data-ima-item': o.v }, list.length > 1 ? K.Grip(o.ar) : null,
        kind === 'colors' && Array.isArray(o.sw) ? h('span', { class: 'ima-sw', 'aria-hidden': 'true' }, o.sw.map((c) => h('i', { style: 'background:' + c }))) : null,
        h('span', { class: 'ima-opt-t' }, h('b', null, o.ar), h('small', { class: 't-small sub', dir: 'ltr' }, o.en || ''),
          kind === 'budgets' ? h('small', { class: 't-small' }, o.max == null ? 'من ' + money(o.min) + ' فيما فوق' : money(o.min) + ' – ' + money(o.max)) : null,
          used.length ? h('small', { class: 't-small sub' }, 'في ' + used.length + ' لوك') : null),
        Button({ size: 'sm', type: 'text', icon: 'edit', label: 'تعديل', attrs: { 'data-ima-edit-item': kind + ':' + o.v }, onClick: () => itemForm(kind, o) }),
        U.IconButton({ icon: 'trash', label: 'حذف', attrs: { 'data-ima-del-item': kind + ':' + o.v }, onClick: () => {
          if (used.length) return K.toast('«' + o.ar + '» في ' + used.length + ' لوك — غيّرها في اللوكات الأول', 'error');
          if (list.length <= 1) return K.toast('لازم القايمة يبقى فيها اختيار واحد على الأقل', 'error');
          K.confirm({ title: 'تحذف «' + o.ar + '»؟', okLabel: 'احذف', okType: 'danger', onOk: () => writeList(kind, list.filter((x) => x.v !== o.v), 'اتحذف') });
        } }));
    }));
    if (list.length > 1) K.sortableRows(wrap, 'data-ima-item', (vs) => { const by = new Map(list.map((x) => [x.v, x])); const next = vs.map((v) => by.get(v)).filter(Boolean); if (kind === 'budgets') { K.toast('النطاقات مترتبة بالسعر — مايتغيّرش ترتيبها', 'error'); R(); return; } writeList(kind, next, 'الترتيب اتحفظ'); });
    return K.Section(LIST_T[kind][0], [wrap], [Button({ size: 'sm', icon: 'plus', label: 'إضافة', attrs: { 'data-ima-add-item': kind }, onClick: () => itemForm(kind, null) }),
      custom ? Button({ size: 'sm', type: 'text', icon: 'refresh', label: 'رجّع الافتراضي', attrs: { 'data-ima-reset': kind }, onClick: () => K.confirm({ title: 'ترجّع «' + LIST_T[kind][0] + '» للافتراضي؟', okLabel: 'رجّع',
        onOk: async () => { const miss = (st.rows || []).filter((r) => (kind === 'rooms' ? r.room && !def.some((o) => o.v === r.room) : kind === 'styles' ? (r.styles || []).some((v) => !def.some((o) => o.v === v)) : kind === 'colors' ? (r.colors || []).some((v) => !def.some((o) => o.v === v)) : false));
          if (miss.length) return K.toast(miss.length + ' لوك بيستخدموا اختيارات مش في الافتراضي — غيّرهم الأول', 'error');
          const x = await D().settingsSet({ [kind]: null }); if (!x.ok) return K.toast(x.message, 'error'); st.set = x.settings; K.toast('رجعت للافتراضي', 'success'); R(); } }) }) : null],
      { sub: kind === 'budgets' ? 'آخر سؤال في صفحة تخيّل — وفيه «أي ميزانية» لوحده' : 'الاختيارات اللي العميل بيشوفها في صفحة تخيّل', th: false, cols: false });
  }
  function listsTab() {
    if (!st.set) { if (!st.loading && !st.setErr) setTimeout(load); return [st.setErr ? U.InlineNote({ kind: 'error', children: st.setErr, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: load }) }) : K.Empty('بنحمّل…', '')]; }
    return RL().KINDS.map(listSection);
  }

  const LV = [['manager', 'مدير'], ['employee', 'موظف'], ['viewer', 'مشاهد']];
  async function loadTools() {
    const M = window.IBMarketing; if (st.tools || !M || !M.imageTools) return;
    st.tools = { loading: true }; let r = null; try { r = await M.imageTools(); } catch (e) { r = null; }
    st.tools = r && r.ok ? { linked: r.linked || [], paused: r.paused || {} } : { err: true }; R();
  }
  function settingsTab() {
    if (!st.set) { if (!st.loading && !st.setErr) setTimeout(load); return [st.setErr ? U.InlineNote({ kind: 'error', children: st.setErr, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: load }) }) : K.Empty('بنحمّل…', '')]; }
    const S = st.set;
    const onCard = K.Section('صفحة تخيّل', [K.Switch({ id: 'ima-on', label: 'الصفحة شغالة للعملاء', checked: !!S.on, disabled: !!st.busy.on,
      help: S.on ? 'أي حد معاه اللينك يقدر يفتحها — من غير تسجيل دخول' : 'مقفولة: اللي يفتح اللينك بيشوف «تخيّل جاي قريب»',
      onChange: async (v) => { st.busy.on = true; R(); const x = await D().settingsSet({ on: v }); st.busy.on = false; if (!x.ok) { K.toast(x.message, 'error'); R(); return; } st.set = x.settings; K.toast(v ? 'صفحة تخيّل اشتغلت' : 'صفحة تخيّل اتقفلت', 'success'); R(); } }),
      !(st.rows || []).some((r) => r.status === 'pub') ? U.InlineNote({ kind: 'warning', children: 'مفيش ولا لوك منشور — العميل هيلاقي الغرف فاضية. انشر لوكات الأول.' }) : null], null, { th: false, cols: false });
    onCard.setAttribute('data-set-instant', '');
    const link = location.origin + location.pathname.replace(/[^/]*$/, '') + 'imagine.html';
    const copy = () => { try { navigator.clipboard.writeText(link).then(() => K.toast('اتنسخ لينك تخيّل', 'success'), () => K.toast('اتنسخ لينك تخيّل')); } catch (e) { K.toast('اتنسخ لينك تخيّل'); } };
    const linkCard = K.Section('لينك صفحة تخيّل', [h('div', { class: 'ima-link' }, h('code', { dir: 'ltr' }, link)),
      h('div', { class: 'row ima-acts' }, Button({ icon: 'copy', label: 'نسخ', attrs: { 'data-ima-copy': '' }, onClick: copy }),
        h('a', { class: 'btn btn-default', href: 'https://wa.me/?text=' + encodeURIComponent('تخيّل بيتك مع ابتكر: ' + link), target: '_blank', rel: 'noopener', 'data-ima-wa': '' }, Icon('whatsapp', 'sm'), 'واتساب'),
        h('a', { class: 'btn btn-default', href: 'imagine.html', target: '_blank', rel: 'noopener', 'data-ima-open-page': '' }, Icon('external', 'sm'), 'افتح صفحة تخيّل'))],
      null, { sub: 'الزرار اللي هيتحط على الموقع بعدين بيودّي على اللينك ده', th: false, cols: false });
    // who edits — the admin changes it (roles × levels, like the assistants' access)
    const roles = ((window.IBDirectory && window.IBDirectory.roles && window.IBDirectory.roles()) || []).filter((r) => r.id !== 'admin' && !r.hidden);
    const cur = S.editors || {};
    const writeEd = async (next, said) => { if (st.busy.ed) return; st.busy.ed = true; R(); const x = await D().editorsSet(next); st.busy.ed = false; if (!x.ok) { K.toast(x.message, 'error'); R(); return; } K.toast(said, 'success'); await load(); };
    const toggle = (r, lv) => { const next = JSON.parse(JSON.stringify(cur)); const L = new Set(next[r.id] || []); const on = L.has(lv[0]); if (on) L.delete(lv[0]); else L.add(lv[0]);
      next[r.id] = LV.map((x) => x[0]).filter((x) => L.has(x)); if (!next[r.id].length) delete next[r.id]; writeEd(next, (on ? 'اتشال ' : 'اتضاف ') + lv[1] + ' «' + r.name + '»'); };
    const edRows = roles.map((r) => h('li', { class: 'ag-acc-row', 'data-ima-role': r.id }, h('b', null, r.name), h('div', { class: 'ag-acc-lv' }, LV.map((lv) => {
      const on = (cur[r.id] || []).includes(lv[0]);
      return S.is_admin ? h('button', { type: 'button', class: 'chip ag-acc-chip', 'aria-pressed': String(on), disabled: !!st.busy.ed, 'data-ima-ed': r.id + ':' + lv[0], onClick: () => toggle(r, lv) }, on ? Icon('check', 'sm') : null, h('span', null, lv[1]))
        : on ? K.Tag('success', lv[1], 'check') : null; }))));
    const edCard = K.Section('مين يعدّل «تخيّل»', [h('ul', { class: 'ag-acc' }, h('li', { class: 'ag-acc-row fixed' }, h('b', null, 'الأدمن'), h('span', { class: 't-small sub' }, 'دايمًا')), edRows),
      U.InlineNote({ children: (S.editors_custom ? 'متعدّلة من الأدمن. ' : 'دلوقتي الافتراضي: «التصميم» مدير وموظف. ') + 'اللي هنا بيشوف صفحة «تخيّل» ويعدّل لوكاتها وقوايمها وإعداداتها. الدور الإضافي بيتحسب «موظف».' }),
      S.is_admin ? null : U.InlineNote({ kind: 'info', children: 'القايمة دي الأدمن بس اللي بيغيّرها.' })],
      S.is_admin && S.editors_custom ? [Button({ size: 'sm', icon: 'refresh', label: 'رجّع الافتراضي', attrs: { 'data-ima-ed-reset': '' }, onClick: () => K.confirm({ title: 'ترجّع «مين يعدّل» للافتراضي؟', text: '«التصميم» مدير وموظف والأدمن.', okLabel: 'رجّع', onOk: () => writeEd(null, 'رجعت للافتراضي') }) })] : null,
      { sub: 'بالدور والمستوى', th: false, cols: false });
    edCard.setAttribute('data-set-instant', '');
    // the AI image tool: one of the tools the system already links (decision 8) — no key, no link here
    const IT = window.IBImageTools; if (!st.tools) setTimeout(loadTools);
    const ai = S.ai || {}; const T = IT ? IT.TOOLS : [];
    const stateOf = (t) => { const s = st.tools; if (!s || s.loading) return 'بنقرا الربط…'; if (s.err) return ''; if ((s.linked || []).includes(t.link)) return 'مربوط'; if (s.paused && s.paused[t.link]) return 'موقوف مؤقتًا'; return 'مش مربوط'; };
    const writeAi = async (next) => { if (st.busy.ai) return; st.busy.ai = true; const x = await D().settingsSet({ ai: next }); st.busy.ai = false; if (!x.ok) { K.toast(x.message, 'error'); R(); return; } st.set = x.settings; K.toast('أداة الصور اتحفظت', 'success'); R(); };
    const toolSel = U.Select({ id: 'ima-ai-tool', label: 'أداة الصور', value: ai.tool || '', placeholder: 'مش محددة', search: false,
      options: T.map((t) => { const s = stateOf(t); return { value: t.id, label: t.short + (s ? ' — ' + s : '') }; }),
      onChange: (v) => { const md = IT.modelFor(v, 'ref') || (IT.modelsOf(v)[0]) || null; writeAi({ tool: v, model: md ? md.id : null }); } });
    const models = ai.tool && IT ? IT.modelsOf(ai.tool) : [];
    const modelSel = ai.tool ? U.Select({ id: 'ima-ai-model', label: 'الموديل', value: ai.model || '', search: models.length > 8, options: models.map((x) => ({ value: x.id, label: x.name })), onChange: (v) => writeAi({ tool: ai.tool, model: v }) }) : null;
    const picked = ai.tool && T.find((t) => t.id === ai.tool); const pState = picked ? stateOf(picked) : '';
    const aiCard = K.Section('أداة الذكاء الاصطناعي للصور', [h('div', { class: 'row cols2' }, toolSel, modelSel),
      picked && pState && pState !== 'مربوط' && pState !== 'بنقرا الربط…' ? U.InlineNote({ kind: 'warning', children: '«' + picked.short + '» ' + pState + ' — بيتربط من «الإعدادات › الربط بالمنصات».' }) : null,
      U.InlineNote({ children: 'من الأدوات اللي متوصّلة أصلًا في السيستم (نفس أدوات الكامبين) — مفيش مفتاح بيتحط هنا. أي أداة جديدة تتربط بتظهر هنا لوحدها. زرار «ولّد صورة الغرفة» في اللوك بيعمل الصورة بالأداة دي (بفلوس على رصيدها — السعر بيظهر قبل «ولّد»)، ولسه تقدر ترفع صورة جاهزة.' })],
      null, { sub: 'Magnific · الـ Space · Higgsfield · OpenAI · Gemini — حسب اللي مربوط', th: false, cols: false });
    aiCard.setAttribute('data-set-instant', '');
    return [onCard, linkCard, edCard, aiCard];
  }

  async function loadStats() {
    if (st.busy.stats) return; st.busy.stats = true; st.statsErr = '';
    const from = new Date(Date.now() - (st.days - 1) * 864e5); const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(from);
    const x = await D().stats(day); st.busy.stats = false; st.statsDays = st.days;
    st.stats = x.ok ? x.rows : []; st.statsErr = x.ok ? '' : x.message;
    D().products(st.stats.filter((r) => r.kind === 'product').map((r) => Number(r.key))).then(R); R();
  }
  function statsTab() {
    if (st.stats === null || st.statsDays !== st.days) { if (!st.busy.stats) setTimeout(loadStats); return [K.Empty('بنحمّل الإحصائيات…', '')]; }
    if (st.statsErr) return [U.InlineNote({ kind: 'error', children: st.statsErr, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: loadStats }) })];
    const S = RL().statsOf(st.stats, cfg());
    const byLook = new Map((st.rows || []).map((r) => [RL().lookKey(r.id), r.title]));
    const per = U.Select({ id: 'ima-days', label: 'الفترة', value: String(st.days), search: false, options: [['7', 'آخر 7 أيام'], ['30', 'آخر 30 يوم'], ['90', 'آخر 90 يوم']].map(([value, label]) => ({ value, label })), onChange: (v) => { st.days = Number(v); R(); } });
    const top = (list) => (list[0] ? list[0][0] + ' (' + list[0][1] + ')' : '—');
    const tbl = (title, list, head) => K.Section(title, [list.length ? U.Table({ cls: 'dt', caption: title, headers: [head, 'العدد'], rows: list.slice(0, 10).map(([k, n]) => [k, K.Num(n)]) }) : K.Empty('لسه مفيش', 'أول ما العملاء يختاروا هتبان هنا.')], null, { th: false, cols: false });
    const looks = S.looks.map(([k, n]) => [byLook.get(k) || 'لوك اتمسح', n]);
    const prods = S.products.map(([k, n]) => { const p = D().productOf(Number(k)); return [p ? p.name : 'منتج #' + k, n]; });
    return [h('div', { class: 'ima-tools' }, per),
      h('div', { class: 'cards' }, K.Stat('مرات فتح الصفحة', S.open), K.Stat('أكتر غرفة', top(S.rooms)), K.Stat('أكتر ستايل', top(S.styles)), K.Stat('أكتر ميزانية', top(S.budgets))),
      U.InlineNote({ children: 'عدّادات من غير أي بيانات عن الشخص — مفيش اسم ولا رقم ولا عنوان (IP).' }),
      h('div', { class: 'ima-stats' }, tbl('الغرف', S.rooms, 'نوع الغرفة'), tbl('الستايلات', S.styles, 'الستايل'), tbl('الألوان', S.colors, 'اللون'), tbl('الميزانيات', S.budgets, 'النطاق'),
        tbl('اللوكات اللي اتفتحت', looks, 'اللوك'), tbl('القطع اللي اتداس عليها', prods, 'القطعة'))];
  }

  const TABS = [['looks', 'اللوكات'], ['lists', 'القوائم'], ['settings', 'الإعدادات'], ['stats', 'الإحصائيات']];
  function view() {
    if (!st.set && !st.loading && !st.setErr && D()) setTimeout(load);
    if (D() && D().can() === false) return [K.PageHead('تخيّل', ''), U.InlineNote({ kind: 'warning', children: 'صفحة «تخيّل» مش من صلاحياتك — الأدمن بيحدد مين يعدّلها.' })];
    const head = K.PageHead('تخيّل', 'صفحة «تخيّل مع ابتكر» للعملاء: اللوكات الجاهزة وقطعها، والقوائم، والإعدادات، والإحصائيات',
      [st.tab === 'looks' ? Button({ type: 'primary', icon: 'plus', label: 'لوك جديد', attrs: { 'data-ima-new': '' }, onClick: () => editLook(null) }) : null,
        Button({ icon: 'external', label: 'افتح صفحة تخيّل', onClick: () => window.open('imagine.html', '_blank', 'noopener') })].filter(Boolean));
    const pub = st.rows ? st.rows.filter((r) => r.status === 'pub').length : null;
    const tabs = K.MainTabs({ items: TABS.map(([id, label]) => ({ id, label, count: id === 'looks' && pub != null ? pub : undefined })), active: st.tab, label: 'أقسام تخيّل',
      onChange: (id) => { st.tab = id; try { history.replaceState(null, '', '#imagine-' + id); } catch (e) { /* sandboxed */ } R(); } });
    const off = st.set && !st.set.on ? U.InlineNote({ kind: 'warning', children: h('span', null, 'صفحة تخيّل مقفولة للعملاء دلوقتي — بتتشغّل من ', h('button', { type: 'button', class: 'ima-ttl', onClick: () => { st.tab = 'settings'; R(); } }, '«الإعدادات»'), '.') }) : null;
    const body = st.tab === 'lists' ? listsTab() : st.tab === 'settings' ? settingsTab() : st.tab === 'stats' ? statsTab() : looksTab();
    return [head, tabs, off, h('div', { class: 'panel ima-panel', role: 'tabpanel', 'aria-labelledby': 'tab-' + st.tab }, ...body.filter(Boolean))].filter(Boolean);
  }
  function route(hs) { const m = /^imagine-(looks|lists|settings|stats)$/.exec(hs); if (m) { st.tab = m[1]; return true; } return false; }
  document.addEventListener('ib:directory', () => { st.rows = null; st.set = null; st.stats = null; st.tools = null; if (window.IBPages.current === 'imagine') R(); });
  document.addEventListener('ib:imagine', () => { if (window.IBPages.current === 'imagine') R(); });
  window.IBImagineAdmin = { load, st, editLook };
  window.IBPages.register('imagine', { title: 'تخيّل', hash: route, defaultHash: () => 'imagine-' + st.tab, view });
})();
