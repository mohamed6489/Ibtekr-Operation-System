// «الستايلات» — شاشة مراجعة شيت الستايلات (SF-031 §4).
//
// Mohamed's shape: a sheet comes in (SKU · style · confidence · reason), and every family shows as one row with the
// product's picture, the current styles, the proposed ones, the confidence and the reason. Nothing is written until he
// presses «نفّذ المختار», and the three counts — هيتغيّر · مش موجود · مكرر — are said on screen before the button.
// High-confidence rows can go in one press; anything else goes one by one. The page locks while a run is going
// (10 products a batch, progress in words), and «رجّع» takes the whole run back by its id.
(function () {
  'use strict';
  const L = () => window.IBStyleSheet, P = () => window.IBProducts, S = () => window.IBShop;
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const esc = (v) =>
    String(v == null ? '' : v).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]),
    );
  const num = (n) => Number(n || 0).toLocaleString('ar-EG');

  const st = {
    sheet: null,
    fams: [],
    audit: null,
    filter: 'all',
    chosen: new Set(),
    run: null,
    busy: false,
    note: '',
    progress: '',
  };
  let box = null;

  // الشيت بيتقرا في المتصفح — نفس المكتبة اللي التستات بتشوفها، مفيش نسخة تانية من القراية
  function takeSheet(text, name) {
    const lib = L();
    if (!lib) {
      st.note = 'مكتبة الشيت مش محمّلة على الصفحة';
      return;
    }
    const rows = lib.parseSheet(text);
    st.sheet = { name: String(name || ''), rows };
    st.fams = lib.families(rows, skusOf());
    st.audit = lib.auditOf(st.fams);
    st.chosen = new Set(st.fams.filter((f) => f.confidence === 'high' && !f.missing && !f.duplicate).map((f) => f.key));
    st.note = '';
    st.run = null;
    st.progress = '';
    draw();
  }

  // الـSKU اللي على الموقع — الرقم اللي هيتربط بيه كل صف
  function skusOf() {
    const out = new Map();
    const rows = (P() && P().list ? P().list() : []) || [];
    rows.forEach((r) => {
      const k = String(r.sku || '').trim();
      if (k) out.set(k, { id: Number(r.id), name: String(r.name || k), image: String(r.image || r.image_url || '') });
    });
    return out;
  }

  function planNow() {
    const fams = st.fams.filter((f) => st.chosen.has(f.key));
    return L().planOf(fams, skusOf());
  }

  function draw() {
    if (!box) return;
    box.innerHTML = '';
    const head = el('div', 'styles-head');
    head.appendChild(el('h3', null, 'ستايلات المنتجات'));
    head.appendChild(
      el(
        'p',
        'muted',
        'ارفع الشيت (SKU · ستايل · ثقة · سبب) — كل عيلة منتج بتظهر في صف، ومفيش كتابة قبل ما تدوس «نفّذ المختار».',
      ),
    );
    box.appendChild(head);

    const pick = el('div', 'styles-pick');
    const file = el('input');
    file.type = 'file';
    file.accept = '.csv,.txt,text/csv';
    file.setAttribute('data-styles-file', '');
    file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => takeSheet(String(rd.result || ''), f.name);
      rd.onerror = () => {
        st.note = 'الشيت مقروءش — جرّب ترفعه تاني';
        draw();
      };
      rd.readAsText(f, 'utf-8');
    });
    pick.appendChild(file);
    box.appendChild(pick);

    if (st.note) box.appendChild(el('p', 'warn', st.note));
    if (!st.fams.length) {
      if (st.sheet) box.appendChild(el('p', 'muted', 'الشيت فاضي — مفيش صف فيه SKU وستايل'));
      return;
    }

    // التلات خانات قبل أي تنفيذ
    const counts = el('div', 'styles-counts');
    counts.innerHTML = '<b>هيتغيّر ' + esc(num(st.audit.change)) + '</b> · مش موجود ' + esc(num(st.audit.missing)) +
      ' · مكرر ' + esc(num(st.audit.duplicate));
    box.appendChild(counts);
    if (st.audit.missing || st.audit.duplicate) {
      box.appendChild(el('p', 'warn', 'الصفوف اللي مش موجودة أو المكررة مش هتتنفّذ — تتصلّح في الشيت وترجع'));
    }

    const bar = el('div', 'styles-bar');
    const fsel = el('select');
    fsel.setAttribute('data-styles-filter', '');
    [['all', 'كل الصفوف'], ['high', 'ثقة عالية'], ['mid', 'ثقة متوسطة'], ['low', 'ثقة ضعيفة']].forEach(([v, t]) => {
      const o = el('option', null, t);
      o.value = v;
      if (v === st.filter) o.selected = true;
      fsel.appendChild(o);
    });
    fsel.addEventListener('change', () => {
      st.filter = fsel.value;
      draw();
    });
    bar.appendChild(fsel);
    const allHigh = el('button', 'btn', 'وافق على العالي');
    allHigh.setAttribute('data-styles-allhigh', '');
    allHigh.addEventListener('click', () => {
      st.fams.filter((f) => f.confidence === 'high' && !f.missing && !f.duplicate).forEach((f) => st.chosen.add(f.key));
      draw();
    });
    bar.appendChild(allHigh);
    const clear = el('button', 'btn', 'فضّي الاختيار');
    clear.addEventListener('click', () => {
      st.chosen.clear();
      draw();
    });
    bar.appendChild(clear);
    box.appendChild(bar);

    const list = el('div', 'styles-rows');
    st.fams.filter((f) => st.filter === 'all' || f.confidence === st.filter).forEach((f) => {
      const row = el('div', 'styles-row');
      row.setAttribute('data-styles-row', f.key);
      if (f.missing || f.duplicate) row.classList.add('bad');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = st.chosen.has(f.key);
      cb.disabled = !!(f.missing || f.duplicate) || st.busy;
      cb.setAttribute('data-styles-choose', f.key);
      cb.addEventListener('change', () => {
        cb.checked ? st.chosen.add(f.key) : st.chosen.delete(f.key);
        counts.innerHTML = '<b>هيتغيّر ' + esc(num(st.audit.change)) + '</b> · مش موجود ' + esc(num(st.audit.missing)) +
          ' · مكرر ' + esc(num(st.audit.duplicate));
      });
      row.appendChild(cb);
      if (f.image) {
        const img = el('img', 'styles-img');
        img.src = f.image;
        img.alt = '';
        img.loading = 'lazy';
        row.appendChild(img);
      }
      const main = el('div', 'styles-main');
      main.appendChild(el('b', null, f.name || f.key));
      main.appendChild(
        el(
          'div',
          'muted',
          'الحالي: ' + (f.current.length ? f.current.join(' · ') : '—') + '  ←  المقترح: ' +
            (f.proposed.length ? f.proposed.join(' · ') : '—'),
        ),
      );
      main.appendChild(
        el('div', 'muted', 'الثقة: ' + L().confidenceAr(f.confidence) + ' — ' + (f.reason || 'مفيش سبب مكتوب')),
      );
      if (f.missing) main.appendChild(el('div', 'warn', 'الـSKU ده مش موجود على الموقع — الصف مش هيتنفّذ'));
      if (f.duplicate) main.appendChild(el('div', 'warn', 'الـSKU ده متكرر في الشيت — الصف مش هيتنفّذ'));
      row.appendChild(main);
      list.appendChild(row);
    });
    box.appendChild(list);

    const foot = el('div', 'styles-foot');
    if (st.progress) foot.appendChild(el('p', 'muted', st.progress));
    const go = el('button', 'btn btn-primary', st.busy ? 'شغّال…' : 'نفّذ المختار');
    go.setAttribute('data-styles-run', '');
    go.disabled = st.busy || !st.chosen.size;
    go.addEventListener('click', run);
    foot.appendChild(go);
    if (st.run && st.run.id) {
      const back = el('button', 'btn', 'رجّع');
      back.setAttribute('data-styles-undo', String(st.run.id));
      back.disabled = st.busy;
      back.addEventListener('click', undo);
      foot.appendChild(back);
    }
    box.appendChild(foot);
    if (st.busy) box.setAttribute('aria-busy', 'true');
    else box.removeAttribute('aria-busy');
  }

  // التنفيذ: دفعة واحدة بتتفتح الأول (عشان الرجوع يلاقيها)، وبعدها 10 منتجات في كل نداء
  async function run() {
    if (st.busy) return;
    const plan = planNow();
    if (!plan.rows.length) {
      st.note = 'مفيش صف سليم في الاختيار';
      draw();
      return;
    }
    st.busy = true;
    st.note = '';
    st.progress = 'بيفتح الدفعة…';
    draw();
    try {
      const opened = await S().styleRunOpen(
        plan.rows.map((r) => ({ id: r.id, sku: r.sku, names: r.names, names_ar: r.namesAr })),
      );
      const runId = Number((opened && (opened.id || opened.run_id)) || 0);
      if (!runId) throw new Error('الدفعة مفتحتش');
      st.run = { id: runId, done: 0, total: plan.rows.length };
      const batches = L().batchesOf(plan.rows, 10);
      for (let i = 0; i < batches.length; i++) {
        st.progress = 'بيكتب ' + num(st.run.done + 1) + '–' + num(st.run.done + batches[i].length) + ' من ' +
          num(st.run.total) + '…';
        draw();
        const upd = batches[i].map((r) => ({ id: r.id, styles: r.names, styles_back: runId }));
        const res = await P().batch(upd, (done, all) => {
          st.progress = 'بيكتب ' + num(st.run.done + done) + ' من ' + num(st.run.total) + '…';
        });
        if (!res || !res.ok) throw new Error(String((res && res.reason) || 'نداء فشل'));
        const failed = (res.failedIds || []).map(Number).filter((x) => x);
        if (failed.length) throw new Error('منتجات فشلت: ' + failed.join(' · '));
        st.run.done += batches[i].length;
      }
      await S().styleRunDone(runId, false);
      st.progress = 'خلص — ' + num(st.run.done) + ' منتج اتكتبوا. «رجّع» بيرجّعهم زي ما كانوا.';
    } catch (e) {
      st.note = 'الدفعة وقفت: ' + String((e && e.message) || e);
      st.progress = st.run ? 'اتكتب ' + num(st.run.done) + ' من ' + num(st.run.total) + ' قبل ما تقف' : '';
    } finally {
      st.busy = false;
      draw();
    }
  }

  async function undo() {
    if (st.busy || !st.run) return;
    st.busy = true;
    st.progress = 'بيرجّع…';
    draw();
    try {
      const of = await S().styleRunOf(st.run.id);
      const rows = (of && (of.rows || of.items)) || [];
      for (
        const b of L().batchesOf(rows.map((r) => ({ id: Number(r.product_id || r.id), sku: String(r.sku || '') })), 10)
      ) {
        const res = await P().batch(b.map((r) => ({ id: r.id, styles_back: st.run.id })));
        if (!res || !res.ok) throw new Error(String((res && res.reason) || 'الرجوع فشل'));
      }
      await S().styleRunDone(st.run.id, true);
      st.progress = 'رجع — الستايلات زي ما كانت قبل الدفعة';
      st.run = null;
    } catch (e) {
      st.note = 'الرجوع وقف: ' + String((e && e.message) || e);
    } finally {
      st.busy = false;
      draw();
    }
  }

  // الشاشة زي شاشات المنتجات: صفحة بتسجّل نفسها، والحالة بتفضل معاها بين الرسمات
  function view() {
    const host = document.createElement('div');
    host.className = 'page-styles';
    host.id = 'pg-styles';
    box = host;
    draw();
    return host;
  }

  window.IBStoreStyles = { view, state: () => st, take: takeSheet };
  const P2 = window.IBPages;
  if (P2 && P2.register) {
    P2.register('styles', {
      title: 'الستايلات',
      hash: (hs) => /^styles(\/|$)/.test(hs),
      defaultHash: () => 'styles',
      view,
    });
  }
})();
