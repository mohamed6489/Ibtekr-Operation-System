/* IBProductStyles — «الستايل من شيت» (ST33 v4، ٢ يناير ٢٠٢٧ — رد كلود `answer-ST33-v1.md` والخطة `2027-01-02-styles.md` قرار ٢).
   بوب أب واحد من تاب «ستايلات المنتجات» في «الإعدادات › القوائم والحالات»، بأربع خطوات:
     ١ الملف: CSV أو Excel بأعمدة ID و SKU و attribute:pa_style (أو «الستايل»)، والستايلات في الخانة الواحدة بينهم «|».
     ٢ العدّ: بيبدأ لوحده ١٠٠ صف في الطلب — أربع أرقام (هيتضاف · هيتغيّر · زي ما هو · فيهم مشكلة) وجدول اللي هيتغيّر واللي فيه مشكلة.
     ٣ التجربة: منتج واحد لكل ستايل من ستايلات الموقع (٥ بالكتير) بيتكتبوا على الموقع، وبعدهم «رجّعهم زي ما كانوا».
     ٤ الباقي: بيتفتح لما الخمسة يبقوا صح على الموقع — شريط «تم X من Y»، «وقّف» بعد الدفعة اللي شغالة، واللي مانفعش باسمه و«جرّب الناقص تاني».
   مفيش حاجة بتتحفظ عندنا: البوب أب اتقفل في النص = ارفع الملف تاني، واللي خلص بيتعدّ «زي ما هو» في العدّ الجديد.
   الكتابة نفسها في woo-sync `products_style` (IBProducts.style) — القراية والكتابة على الموقع بس، ومفيش أي كتابة قبل الخطوة ٣. */
(function (root) {
  'use strict';
  const U = root.IBUI, K = root.IBKit;
  const { h, Icon, Button } = U;
  const PR = () => root.IBProducts;
  const ST = () => root.IBStudio;
  const STEP_MAX = 4;
  const TRIAL_MAX = 5;
  const SHOW_MAX = 50; // a table's rows in the count (the numbers above say them all)
  const SPLIT = '|';
  const STYLE_HEADERS = ['attribute:pa_style', 'pa_style', 'attribute: pa_style', 'الستايل', 'ستايل', 'style', 'attribute:style'];
  const ID_HEADERS = ['id', 'رقم المنتج', 'المعرف'];
  const SKU_HEADERS = ['sku', 'الكود', 'كود المنتج'];
  const NAME_MAX = 40;

  const n0 = (n) => K.n0(n || 0);
  const few = (n) => (n === 1 ? 'منتج واحد' : n === 2 ? 'منتجين' : n0(n) + ' منتجات'); // the trial: 1 to 5
  const fold = (v) => String(v == null ? '' : v).replace(/^\ufeff/, '').normalize('NFD').replace(/\p{M}/gu, '').replace(/\u0640/g, '').toLowerCase()
    .replace(/[ىی]/g, 'ي').replace(/ة/g, 'ه').replace(/[أإآٱ]/g, 'ا').replace(/[^\p{L}\p{N}]+/gu, '');
  const plain = (v) => String(v == null ? '' : v).replace(/^\ufeff/, '').trim();
  const digits = (v) => plain(v).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776)).replace(/[^\d]/g, '');

  // ---------- الشيت: صفوف الخلايا → صفوف الستايلات (خالصة، ومختبرة في node) ----------
  // { rows: [{ line, id, sku, styles }], bad: [{ line, why }], header, total } — والصف الناقص أو رقمه متكرر بيتقال برقم السطر ومايتبعتش
  function parseSheet(cells) {
    const all = (Array.isArray(cells) ? cells : []).map((r, i) => ({ r, line: i + 1 })).filter((x) => Array.isArray(x.r) && x.r.some((c) => plain(c) !== '')); // the line as the sheet numbers it, blank lines counted
    const grid = all.map((x) => x.r);
    if (!grid.length) return { rows: [], bad: [], header: null, total: 0, error: 'empty' };
    const head = grid[0].map((c) => plain(c).toLowerCase());
    const at = (names) => head.findIndex((c) => names.includes(c));
    const idAt = at(ID_HEADERS), skuAt = at(SKU_HEADERS), styleAt = at(STYLE_HEADERS);
    if (idAt < 0 || styleAt < 0) return { rows: [], bad: [], header: grid[0].map(plain), total: grid.length - 1, error: 'columns' };
    const rows = []; const bad = []; const seen = new Set();
    for (let i = 1; i < grid.length; i++) {
      const line = all[i].line; const r = grid[i];
      const id = Number(digits(r[idAt]));
      if (!Number.isInteger(id) || id <= 0) { bad.push({ line, why: 'id' }); continue; }
      if (seen.has(id)) { bad.push({ line, why: 'dup', id }); continue; }
      const sku = skuAt >= 0 ? plain(r[skuAt]) : '';
      if (!sku) { bad.push({ line, why: 'sku', id }); continue; }
      const styles = plain(r[styleAt]).split(SPLIT).map((x) => plain(x)).filter((x) => x && x.length <= NAME_MAX && !/[<>%]/.test(x));
      const uniq = [...new Set(styles)];
      if (!uniq.length) { bad.push({ line, why: 'styles', id }); continue; }
      seen.add(id);
      rows.push({ line, id, sku, styles: uniq });
    }
    return { rows, bad, header: grid[0].map(plain), total: rows.length + bad.length };
  }

  // ---------- الملف → خلايا (CSV / TSV / Excel زي شيت العملاء) ----------
  function loadXLSX() {
    if (root.XLSX) return Promise.resolve(root.XLSX);
    return new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'js/vendor/xlsx.full.min.js'; sc.onload = () => res(root.XLSX); sc.onerror = rej; document.head.append(sc); });
  }
  function readSheetFile(file, cb) {
    const end = (text) => {
      const X = root.IbtekrDataX;
      const csv = X && X.parseCSV ? X.parseCSV(text) : null; // { headers, rows }
      const cells = csv ? (csv.headers.length ? [csv.headers].concat(csv.rows) : []) : text.split(/\r?\n/).filter((l) => l !== '').map((l) => l.split(/[,\t;]/));
      cb(parseSheet(cells));
    };
    if (/\.(xlsx|xls)$/i.test(file.name)) {
      loadXLSX().then((XL) => file.arrayBuffer().then((buf) => {
        const wb = XL.read(buf, { type: 'array' });
        end(XL.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]], { FS: '\t' }));
      })).catch(() => cb({ rows: [], bad: [], total: 0, error: 'excel' }));
      return;
    }
    file.text().then(end).catch(() => cb({ rows: [], bad: [], total: 0, error: 'read' }));
  }

  // ---------- الحالة ----------
  const S = { step: 1, name: '', rows: [], bad: [], counts: null, countRows: [], err: '', counting: false, trial: null, run: null, stopped: false };
  let M = null; let draw = () => {};
  const reset = () => { Object.assign(S, { step: 1, name: '', rows: [], bad: [], counts: null, countRows: [], err: '', counting: false, trial: null, run: null, stopped: false }); };

  const msg = (code) => (code === 'empty' ? 'الشيت فاضي' : code === 'columns' ? 'مفيش عمود ID أو عمود attribute:pa_style' : code === 'excel'
    ? 'معرفناش نقرا ملف Excel هنا — احفظه CSV وارفعه تاني' : code === 'read' ? 'معرفناش نقرا الملف — جرّب تاني' : 'في مشكلة في الملف');
  const whyOf = (w) => (w === 'id' ? 'رقم المنتج مش رقم' : w === 'dup' ? 'الرقم متكرر في الشيت' : w === 'sku' ? 'مفيش SKU في الصف' : w === 'styles' ? 'مفيش ستايل في الصف' : w);
  const stateWord = (s) => (s === 'same' ? 'زي ما هو' : s === 'replace' ? 'هيتغيّر' : s === 'add' ? 'هيتضاف' : s === 'missing' ? 'المنتج مش على الموقع'
    : s === 'sku' ? 'الـ SKU مختلف عن الموقع' : s === 'not_en' ? 'ده منتج عربي مش الإنجليزي' : s);
  // the rows that may be written: the count refused the others (not on the site, another SKU, an Arabic copy) — they never reach a write
  const stateOf = (id) => { const r = (S.countRows || []).find((x) => x.id === id); return r ? r.state : 'add'; };
  const writable = () => { const bad = new Set((S.countRows || []).filter((r) => ['missing', 'sku', 'not_en'].includes(r.state)).map((r) => r.id)); return S.rows.filter((r) => !bad.has(r.id)); };
  // a write that did not go at all (no answer, refused, the site's writes are off) — some products failing is an answer with their names
  const notSent = (r) => !r || !!r.reason || !!r.error || r.result === 'skipped';
  const siteStyles = () => (ST() && ST().siteStyles ? ST().siteStyles() : []) || [];
  const recOf = (id) => (PR() && PR().get ? PR().get(id) : null);
  const nameOf = (id) => { const r = recOf(id); return r ? (r.nameAr || r.nameEn || '#' + id) : '#' + id; };
  const safeSrc = (s) => (typeof s === 'string' && s.startsWith('https://') ? s : '');
  const Thumb = (id) => { const r = recOf(id); const src = r ? safeSrc(r.img) : '';
    return h('span', { class: 'thumb' }, src ? h('img', { src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : Icon('image')); };
  const link = (href, label) => (href ? h('a', { class: 'btn btn-default sm', href, target: '_blank', rel: 'noopener', 'data-style-link': label }, label, Icon('chevL', 'sm')) : null);
  const stepsLine = () => h('div', { class: 't-small', 'data-styles-step': String(S.step) }, 'خطوة ' + n0(S.step) + ' من ' + n0(STEP_MAX) + ' — ' + ['الملف', 'العدّ', 'التجربة', 'الباقي'][S.step - 1]);

  // ---------- الخطوة ١: الملف ----------
  function drawFile() {
    const inp = h('input', { type: 'file', id: 'pst-file', class: 'sr-file', accept: '.csv,.tsv,.txt,.xlsx,.xls', onChange: () => { const f = inp.files && inp.files[0]; if (f) takeFile(f); } });
    M.setBody(h('div', { class: 'stack', 'data-styles-file': '' },
      h('label', { class: 'drop', for: 'pst-file' }, Icon('upload'), h('b', null, S.name ? 'غيّر الشيت (' + S.name + ')' : 'ارفع شيت الستايلات'),
        h('small', null, 'Excel أو CSV · أعمدة ID و SKU و attribute:pa_style (أو «الستايل») · أكتر من ستايل في الخانة بينهم |'), inp),
      h('div', { class: 'row-f' }, Button({ size: 'sm', type: 'text', icon: 'download', label: 'نزّل نموذج الشيت', attrs: { 'data-styles-sample': '' }, onClick: () => K.saveFile('نموذج-ستايلات.csv', 'ID,SKU,attribute:pa_style\r\n501,SKU-501,Rustic\r\n502,SKU-502,"Bohemian|Modern"\r\n', 'text/csv') })),
      S.err ? U.InlineNote({ kind: 'error', children: S.err }) : null,
      S.rows.length ? U.InlineNote({ children: h('span', { 'data-styles-file-ok': '' }, 'الشيت فيه ' + n0(S.rows.length) + ' صف' + (S.bad.length ? ' و' + n0(S.bad.length) + ' صف فيه مشكلة' : '')) }) : null));
    M.setFooter(Button({ label: 'إلغاء', onClick: () => M.close() }), Button({ type: 'primary', label: 'كمّل', disabled: !S.rows.length, attrs: { 'data-styles-next': '' }, onClick: () => { S.step = 2; count(); } }));
  }
  function takeFile(file) {
    S.name = file.name; S.err = '';
    readSheetFile(file, (res) => {
      if (res.error) { S.rows = []; S.bad = []; S.err = msg(res.error); draw(); return; }
      S.rows = res.rows; S.bad = res.bad; S.counts = null; draw();
    });
  }

  // ---------- الخطوة ٢: العدّ ----------
  async function count() {
    S.counting = true; S.err = ''; S.counts = null; draw();
    const r = await PR().style(S.rows, { commit: false });
    S.counting = false;
    if (!r || !r.ok) { S.err = whyFail(r); draw(); return; }
    S.counts = r.counts; S.countRows = r.rows || [];
    const seen = S.countRows.filter((x) => x.state !== 'same' && x.state !== 'missing').slice(0, SHOW_MAX).map((x) => x.id).concat(trialPick().map((x) => x.id));
    if (seen.length) await PR().refresh(seen); // the names and the pictures of the rows on the screen
    draw();
  }
  function whyFail(r) {
    if (!r) return 'في مشكلة في الاتصال — جرّب تاني';
    if (r.result === 'skipped') return 'الكتابة على الموقع مقفولة دلوقتي';
    if (r.reason === 'forbidden') return 'مش مسموحلك تعدّل ستايلات المنتجات';
    if (r.reason === 'invalid') return 'في بيانات مش مقبولة — راجع الشيت';
    if (r.reason === 'too_many') return 'الشيت أكبر من الحد — قسّمه';
    if (r.error === 'unknown_style') return 'الستايل «' + (r.name || '') + '» مش على الموقع';
    if (r.error === 'no_attribute') return 'الموقع مالوش خاصية Style';
    return 'في مشكلة في الاتصال — جرّب تاني';
  }
  function drawCount() {
    const c = S.counts;
    const problems = (S.bad || []).map((b) => [String(b.line), b.id ? '#' + b.id : '—', whyOf(b.why)]);
    const serverBad = (S.countRows || []).filter((r) => r.state === 'missing' || r.state === 'sku' || r.state === 'not_en');
    const changes = (S.countRows || []).filter((r) => r.state === 'replace');
    const want = new Map(S.rows.map((r) => [r.id, r]));
    const table = (headers, rows) => (rows.length ? h('div', { class: 'stack' }, U.Table({ headers, rows: rows.slice(0, SHOW_MAX) }), rows.length > SHOW_MAX ? h('div', { class: 't-small' }, 'و' + n0(rows.length - SHOW_MAX) + ' تانيين') : null) : null);
    M.setBody(h('div', { class: 'stack', 'data-styles-count': '' },
      S.counting ? h('div', { class: 't-small' }, 'بنجيب الستايلات من الموقع…') : null,
      S.err ? U.InlineNote({ kind: 'error', children: S.err }) : null,
      c ? h('div', { class: 'stack', 'data-styles-numbers': '' },
        h('div', { class: 'row-flex' }, K.Kv([
          ['هيتضاف لهم ستايل', n0(c.add)],
          ['هيتغيّر', n0(c.replace)],
          ['زي ما هو', n0(c.same)],
          ['فيهم مشكلة', n0((c.missing || 0) + (c.sku || 0) + (c.not_en || 0) + (S.bad || []).length)],
        ])),
        U.InlineNote({ children: h('b', { 'data-styles-nowrite': '' }, 'لسه ماتكتبش أي حاجة على الموقع') }),
        table(['المنتج', 'دلوقتي', 'بعد كده'], changes.map((r) => [h('span', { class: 'vr-prod' }, Thumb(r.id), h('span', null, nameOf(r.id))), (r.now || []).join('، ') || '—',
          ((want.get(r.id) || {}).styles || []).join('، ')])),
        table(['سطر', 'المنتج', 'المشكلة'], problems.concat(serverBad.map((r) => [String((want.get(r.id) || {}).line || '—'), '#' + r.id + (recOf(r.id) ? ' ' + nameOf(r.id) : ''), stateWord(r.state)])))) : null));
    M.setFooter(Button({ label: 'غيّر الشيت', onClick: () => { S.step = 1; draw(); } }),
      Button({ type: 'primary', label: 'جرّب على ' + few(c ? trialPick().length : TRIAL_MAX), disabled: !c || S.counting || !writable().length, attrs: { 'data-styles-trial': '' }, onClick: () => { S.step = 3; trial(); } }));
  }

  // ---------- الخطوة ٣: التجربة ----------
  // منتج واحد لكل ستايل من ستايلات الموقع (٥ بالكتير)، من صفوف الشيت اللي عليها الستايل ده
  function trialPick() {
    const site = siteStyles(); const out = []; const used = new Set(); const may = writable();
    const from = may.filter((r) => stateOf(r.id) !== 'same').concat(may.filter((r) => stateOf(r.id) === 'same')); // one that changes first: there is something to look at
    for (const s of site) {
      const keys = [fold(s.en), fold(s.ar)].filter(Boolean);
      const row = from.find((r) => !used.has(r.id) && r.styles.some((x) => keys.includes(fold(x))));
      if (row) { used.add(row.id); out.push(row); }
      if (out.length >= TRIAL_MAX) break;
    }
    return out;
  }
  async function trial() {
    const picked = trialPick();
    S.trial = { picked, busy: true, done: false, failed: [], before: [], restored: false };
    draw();
    if (!picked.length) { S.trial.busy = false; S.trial.done = true; draw(); return; }
    const r = await PR().style(picked, { commit: true });
    S.trial.busy = false; S.trial.done = true;
    if (notSent(r)) S.trial.err = whyFail(r);
    if (!r) { draw(); return; }
    S.trial.failed = (r.failedIds || []).concat(r.arFailedIds || []);
    S.trial.before = r.before || [];
    S.trial.changedOther = r.changedOther || [];
    draw();
  }
  async function trialBack() {
    const t = S.trial; if (!t || !t.before || !t.before.length) return;
    t.busy = true; draw();
    const rows = t.before.map((b) => ({ id: Number(b.id), sku: (S.rows.find((x) => x.id === Number(b.id)) || {}).sku || '', styles: b.styles || [] }));
    const r = await PR().style(rows, { commit: true, restore: true });
    t.busy = false; t.restored = !!(r && r.ok); t.err = t.restored ? null : notSent(r) ? whyFail(r) : 'مارجعوش كلهم — جرّب تاني';
    draw();
  }
  function trialOk() { const t = S.trial; return !!(t && t.done && t.picked.length && !t.err && !t.failed.length && !(t.changedOther || []).length && !t.restored); }
  function drawTrial() {
    const t = S.trial || { picked: [], busy: false, done: false, failed: [] };
    const rows = t.picked.map((r) => {
      const rec = recOf(r.id); const arId = rec ? rec.arId : null; const ar = arId ? recOf(arId) : null;
      const bad = t.failed.includes(r.id);
      return [h('span', { class: 'vr-prod' }, Thumb(r.id), h('b', null, nameOf(r.id))),
        r.styles.join('، '), h('span', null, link(rec && rec.permalink, 'الإنجليزي'), ' ', link(ar && ar.permalink, 'العربي')),
        t.done ? K.Tag(bad ? 'error' : 'success', bad ? 'مانفعش' : 'صح على الموقع') : '—'];
    });
    M.setBody(h('div', { class: 'stack', 'data-styles-trial': '' },
      h('div', { class: 't-small' }, 'بنجرب على ' + few(t.picked.length) + ' — واحد لكل ستايل من ستايلات الموقع. دول بس اللي هيتكتبوا دلوقتي.'),
      t.busy ? h('div', { class: 't-small', 'data-styles-trial-busy': '' }, 'بنكتب على الموقع…') : null,
      t.err ? U.InlineNote({ kind: 'error', children: t.err }) : null,
      rows.length ? U.Table({ headers: ['المنتج', 'الستايل', 'اللينكات', 'النتيجة'], rows }) : U.InlineNote({ kind: 'warning', children: 'مفيش صف في الشيت على أي ستايل من ستايلات الموقع' }),
      t.changedOther && t.changedOther.length ? U.InlineNote({ kind: 'error', children: 'منتج اتغيّرت فيه حاجة تانية غير الستايل: ' + t.changedOther.map((id) => '#' + id + ' ' + nameOf(id)).join('، ') }) : null,
      t.restored ? U.InlineNote({ children: 'رجّعناهم زي ما كانوا' }) : null));
    M.setFooter(Button({ label: 'رجّعهم زي ما كانوا', disabled: t.busy || !t.done || !t.before.length || t.restored, attrs: { 'data-styles-back': '' }, onClick: () => trialBack() }),
      Button({ type: 'primary', label: 'كمّل الباقي', disabled: !trialOk(), attrs: { 'data-styles-rest': '' }, onClick: () => askRest() }));
  }

  // ---------- الخطوة ٤: الباقي ----------
  const restRows = () => { const tried = new Set((S.trial && S.trial.picked || []).map((r) => r.id)); return writable().filter((r) => !tried.has(r.id)); };
  function askRest() {
    const rest = restRows(); const go = () => { S.step = 4; S.run = { rest, done: 0, total: rest.length, busy: false, failed: [], changedOther: [] }; run(); };
    if (!rest.length) { go(); return; }
    K.confirm({ title: 'نكتب الستايل على ' + n0(rest.length) + ' منتج؟', text: 'هيتكتب على الموقع، الإنجليزي والعربي. تقدر توقّف في أي وقت.', okLabel: 'اكتبهم', onOk: go });
  }
  // from where the last run reached («وقّف» or a request with no answer): `done` counts the rows whose request came back
  async function run() {
    const x = S.run; S.stopped = false; x.err = null;
    const from = x.done; const left = x.rest.slice(from);
    if (!left.length) { draw(); return; }
    x.busy = true; draw();
    const r = await PR().style(left, { commit: true, stop: () => S.stopped, onProgress: (done) => { x.done = from + done; draw(); } });
    x.busy = false;
    if (notSent(r)) x.err = whyFail(r);
    const sent = new Set(x.rest.slice(0, x.done).map((o) => o.id)); // the ones of a request with no answer are not «failed»: «كمّل» sends them again
    if (r) { x.failed = [...new Set(x.failed.concat(r.failedIds || [], r.arFailedIds || []))].filter((id) => sent.has(id)); x.changedOther = x.changedOther.concat(r.changedOther || []); }
    draw();
  }
  function drawRun() {
    const x = S.run || { rest: [], done: 0, total: 0, busy: false, failed: [] };
    const total = x.total || 0; const pct = total ? Math.min(1, x.done / total) : 0;
    const failed = (x.failed || []).map((id) => ({ id, sku: (S.rows.find((r) => r.id === id) || {}).sku || '', styles: (S.rows.find((r) => r.id === id) || {}).styles || [] }));
    M.setBody(h('div', { class: 'stack', 'data-styles-run': '' },
      h('div', { class: 't-small', 'data-styles-progress-text': '' }, 'تم ' + n0(x.done) + ' من ' + n0(total) + (S.stopped ? (x.busy ? ' — هنوقف بعد الدفعة دي' : ' — وقفت') : '')),
      U.ProgressBar('brand', pct),
      x.err ? U.InlineNote({ kind: 'error', children: x.err }) : null,
      x.busy ? h('div', { class: 't-small' }, 'بنكتب على الموقع…') : null,
      !x.busy && !x.err && !failed.length && !(x.changedOther || []).length && x.done >= total ? U.InlineNote({ children: 'خلصوا كلهم على الموقع' }) : null,
      failed.length ? h('div', { class: 'stack', 'data-styles-failed': '' }, h('b', null, 'مانفعش ' + n0(failed.length) + ':'),
        h('div', { class: 't-small' }, failed.slice(0, 20).map((f) => '#' + f.id + ' ' + nameOf(f.id)).join('، ') + (failed.length > 20 ? '…' : ''))) : null,
      x.changedOther && x.changedOther.length ? U.InlineNote({ kind: 'error', children: 'اتغيّر فيهم حاجة تانية غير الستايل — وقفنا: ' + x.changedOther.map((id) => '#' + id).join('، ') }) : null));
    M.setFooter(
      x.busy ? Button({ label: 'وقّف', disabled: S.stopped, attrs: { 'data-styles-stop': '' }, onClick: () => { S.stopped = true; draw(); } })
        : x.done < total && !(x.changedOther || []).length ? Button({ label: 'كمّل', attrs: { 'data-styles-go-on': '' }, onClick: () => run() })
        : failed.length ? Button({ label: 'جرّب الناقص تاني', attrs: { 'data-styles-retry': '' }, onClick: () => retry(failed) }) : null,
      Button({ type: 'primary', label: 'خلص', disabled: x.busy, onClick: () => M.close() }));
  }
  async function retry(failed) {
    if (!failed.length || !S.run) return;
    S.run.busy = true; S.run.failed = []; S.run.err = null; draw();
    const r = await PR().style(failed.map((f) => ({ id: f.id, sku: f.sku, styles: f.styles })), { commit: true });
    S.run.busy = false;
    if (notSent(r)) S.run.err = whyFail(r);
    if (r) { S.run.failed = (r.failedIds || []).concat(r.arFailedIds || []); S.run.changedOther = (S.run.changedOther || []).concat(r.changedOther || []); }
    draw();
  }

  // ---------- الرسم ----------
  function drawAll() {
    if (!M) return;
    if (S.step === 1) drawFile(); else if (S.step === 2) drawCount(); else if (S.step === 3) drawTrial(); else drawRun();
  }
  function open() {
    reset();
    M = U.Modal({ title: 'الستايل من شيت', body: [], footer: [], onClose: () => { M = null; S.stopped = true; } }); // closed midway: the request in hand ends, no other goes
    M.el.classList.add('wide');
    const head = h('div', { class: 'stack' });
    const wrap = () => { if (!M) return; const b = M.el.querySelector('.modal-b'); if (b && head.parentNode !== b) b.prepend(head); head.replaceChildren(stepsLine()); };
    draw = () => { drawAll(); wrap(); };
    draw();
    return M;
  }

  root.IBProductStyles = { open, parseSheet };
})(window);
