/* «شركات الشحن» — a tab in «الإعدادات › الربط بالمنصات» (Safwat 7 Dec: «جوه الربط بالمنصات»;
   docs/superpowers/plans/2026-12-07-shipping-tracking.md task 2, decision 9). Not a block: block 17 draws it in one line.
   A card a company — its logo, its name, «API» (Bosta: the system reads its states with our key — the key itself stays on Bosta's card in
   «الموقع والبيانات») or «يدوي», its tracking link, the account its money lands in, and a switch «شغّالة». «+ شركة شحن» adds one by
   hand; ⋮ «تعديل» / «حذف» (a company with shipments, and Bosta, are switched off — never deleted). All on IBShipping (0237).
     IBShipCos.view({ redraw, bosta })   the tab's body (bosta = Bosta's integration card from the links, for its key's state)
   The writes save on their own (the admin's — the settings page is the admin's). */
(function () {
  'use strict';
  const U = () => window.IBUI; const K = () => window.IBKit; const S = () => window.IBShipping;
  const h = (...a) => U().h(...a);
  const LOGO_SIDE = 96;
  let asked = false;

  // a logo of the admin's own: PNG / JPG / WebP up to 2 MB, drawn here to 96×96 (the middle square), kept as a data: URI ≤ 40 000 characters
  function logoFrom(file) {
    return new Promise((resolve) => {
      if (!file) { resolve({ error: '' }); return; }
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { resolve({ error: 'اللوجو لازم يبقى صورة PNG أو JPG أو WebP' }); return; }
      if (file.size > 2 * 1024 * 1024) { resolve({ error: 'الصورة أكبر من 2 ميجا' }); return; }
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => {
        try {
          const cv = document.createElement('canvas'); cv.width = LOGO_SIDE; cv.height = LOGO_SIDE; const g = cv.getContext('2d');
          const side = Math.min(img.naturalWidth, img.naturalHeight); const sx = (img.naturalWidth - side) / 2; const sy = (img.naturalHeight - side) / 2;
          g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, side, side, 0, 0, LOGO_SIDE, LOGO_SIDE);
          const max = S().LOGO_MAX; const fits = (d) => typeof d === 'string' && /^data:image\/(png|webp|jpeg);base64,/.test(d) && d.length <= max;
          const out = [cv.toDataURL('image/png'), cv.toDataURL('image/webp', 0.9), cv.toDataURL('image/jpeg', 0.85)].find(fits);
          resolve(out ? { data: out } : { error: 'الصورة تفاصيلها كتير — جرّب لوجو أبسط' });
        } catch (e) { resolve({ error: 'ماقدرتش أقرا الصورة دي' }); } finally { URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve({ error: 'ماقدرتش أقرا الصورة دي' }); };
      img.src = url;
    });
  }

  const logoOf = (c, size) => (c.logo ? h('img', { class: 'shipco-logo', src: c.logo, alt: '', width: size, height: size })
    : h('span', { class: 'shipco-logo shipco-mono', 'aria-hidden': 'true' }, (c.name || '؟').trim().slice(0, 1)));

  function companyForm(c, redraw) {
    const KK = K(); const SS = S(); const isNew = !c;
    const values = { name: c ? c.name : '', trackUrl: c ? c.trackUrl : '', account: c ? c.account : SS.ACCOUNTS[0], active: c && !c.active ? 'off' : 'on', logo: c ? c.logo : '', logoErr: '' };
    KK.form({
      title: isNew ? 'إضافة شركة شحن' : 'تعديل «' + c.name + '»',
      values,
      note: c && c.kind === 'api' ? U().InlineNote({ children: 'بوسطة مربوطة بالسيستم: حالات الشحنات بتتسحب منها بمفتاحها (المفتاح في كارت «بوسطة» في «الموقع والبيانات»).' })
        : isNew ? U().InlineNote({ children: 'الشركة الجديدة بتبقى «يدوي»: المرحلة بتتغيّر من تاب «التتبع» في الأوردرات بإيد الفريق.' }) : null,
      fields: (f, e, set, draw) => {
        const inp = h('input', { type: 'file', id: 'shipco-logo-file', class: 'sr-file', accept: 'image/png,image/jpeg,image/webp', onChange: async () => {
          const r = await logoFrom(inp.files[0]); if (r.data) { f.logo = r.data; f.logoErr = ''; } else f.logoErr = r.error || ''; draw(); } });
        return [
          KK.field.text('name', 'اسم الشركة', f, e, set, { required: true, maxlength: SS.NAME_MAX }),
          U().FieldShell({ id: 'shipco-logo-file', label: 'اللوجو', error: f.logoErr || e.logo, help: 'PNG أو JPG أو WebP — بيتصغّر لمربع ' + LOGO_SIDE + '×' + LOGO_SIDE },
            h('div', { class: 'shipco-logo-row', 'data-shipco-logo': f.logo ? 'set' : '' }, logoOf({ name: f.name, logo: f.logo }, 40), inp,
              h('label', { class: 'btn btn-sm', for: 'shipco-logo-file' }, f.logo ? 'غيّر اللوجو' : 'ارفع لوجو'),
              f.logo ? U().Button({ size: 'sm', type: 'text', label: 'شيل اللوجو', attrs: { 'data-shipco-logo-clear': '' }, onClick: () => { f.logo = ''; draw(); } }) : null)),
          KK.field.text('trackUrl', 'لينك التتبع', f, e, set, { dir: 'ltr', placeholder: 'https://…/{tracking}', maxlength: SS.URL_MAX, help: 'اكتب {tracking} مكان رقم التتبع — اللينك بيتفتح من تاب «التتبع» في الأوردرات' }),
          KK.field.select('account', 'الحساب', SS.ACCOUNTS, f, e, set, { required: true, help: 'الحساب اللي فلوس الشحنات بتنزل فيه — بيتختار افتراضي وبيتغيّر وقتها' }),
          KK.field.select('active', 'الحالة', [{ value: 'on', label: 'شغّالة' }, { value: 'off', label: 'موقوفة' }], f, e, set, { help: f.active === 'off' ? 'مش هتظهر في «شحن مع…» لحد ما تشتغل — الشحنات اللي معاها بتفضل' : null })];
      },
      validate: (f) => { const bad = SS.check({ id: c ? c.id : null, name: f.name, trackUrl: f.trackUrl, account: f.account, logo: f.logo });
        return bad ? { [bad === 'exists' ? 'name' : bad === 'track_url' ? 'trackUrl' : bad]: SS.MESSAGES[bad] } : {}; },
      submitLabel: isNew ? 'إضافة' : 'حفظ',
      submit: (f, m) => {
        m._busy = true;
        SS.save({ id: c ? c.id : null, name: f.name, trackUrl: f.trackUrl, account: f.account, logo: f.logo, active: f.active !== 'off' }).then((r) => {
          m._busy = false; if (!r.ok) { KK.toast(r.message, 'error'); return; } m.close(); KK.toast(isNew ? 'اتضافت «' + String(f.name).trim() + '»' : 'اتحفظت', 'success'); redraw();
        });
        return false;
      },
    });
  }

  function deleteAsk(c, redraw) {
    K().confirm({ title: 'حذف «' + c.name + '»', text: 'الشركة هتتشال من القايمة. لو عليها شحنات مش هتتمسح — وقّفها بدل كده.', okType: 'danger', okLabel: 'حذف',
      onOk: async () => { const r = await S().remove(c.id); if (!r.ok) { K().toast(r.message, 'error'); return; } K().toast('اتشالت «' + c.name + '»', 'success'); redraw(); } });
  }

  // 0267 (Safwat 15 Dec — ship-money-pickup decisions 1–5): Bosta's transfer — «نظام التحويل» (weekly: every Wednesday · daily: every day
  // but Friday; settings «bosta».cashout, saved on its own) and, while no transfer is recorded, the opening one (the whole balance)
  let cashCount = null; let cashAsked = false;
  function cashBox(redraw) {
    const KK = K(); const ST = window.IBSettings; const T = window.IBTracking;
    if (!ST || !ST.section) return null;
    const mode = ST.section('bosta').cashout === 'daily' ? 'daily' : 'weekly';
    if (!cashAsked && T && T.cashoutCount) { cashAsked = true; T.cashoutCount().then((n) => { cashCount = n; redraw(); }); }
    const sel = U().Select({ id: 'bosta-cashout-mode', value: mode, search: false, options: [{ value: 'weekly', label: 'أسبوعي — كل أربع' }, { value: 'daily', label: 'يومي — كل يوم ما عدا الجمعة' }],
      onChange: async (v) => { const r = await ST.save('bosta', { cashout: v === 'daily' ? 'daily' : 'weekly' }); if (!r || !r.ok) KK.toast('ماقدرتش أحفظ — جرّب تاني', 'error'); else KK.toast(v === 'daily' ? 'التحويل بقى يومي' : 'التحويل بقى أسبوعي', 'success'); redraw(); } });
    const open = cashCount === 0 && T && T.cashoutOpen ? U().Button({ size: 'sm', icon: 'wallet', label: 'حوّل رصيد بوسطة الحالي لحساب البنك', attrs: { 'data-bosta-open': '' }, onClick: () => {
      KK.confirm({ title: 'تحويل رصيد بوسطة الحالي', text: 'بيتسجّل تحويل واحد بكل رصيد «حساب بوسطة» دلوقتي لـ «حساب البنك»، وحساب التحويلات بيبدأ من بكرة. مرة واحدة بس.', okLabel: 'حوّل',
        onOk: async () => { const r = await T.cashoutOpen('حساب البنك'); if (!r.ok) { KK.toast(r.reason === 'recorded' ? 'فيه تحويل متسجّل قبل كده' : r.reason === 'invalid' && r.field === 'amount' ? 'رصيد «حساب بوسطة» صفر' : 'ماقدرتش أسجّل التحويل — جرّب تاني', 'error'); return; }
          cashCount = 1; KK.toast('اتحوّل ' + Number(r.amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م لحساب البنك', 'success'); redraw(); } }); } }) : null;
    return h('div', { class: 'shipco-cash', 'data-bosta-cash': mode },
      U().FieldShell({ id: 'bosta-cashout-mode', label: 'نظام التحويل', help: 'التذكير 10 الصبح ويتكرر 6 م لحد «حولت»، والمبلغ = صافي الشحنات اللي اتسلّمت من بعد آخر تحويل لحد امبارح' }, sel), open);
  }

  function card(c, o, redraw) {
    const KK = K(); const SS = S();
    const sample = SS.linkOf(c.id, '123456');
    const keyLine = c.kind === 'api' && o.bosta ? h('div', { class: 't-small', 'data-shipco-key': o.bosta.status === 'متصل' ? 'on' : 'off' }, 'المفتاح: ' + (o.bosta.paused ? 'موقوف مؤقتًا' : o.bosta.status === 'متصل' ? 'متصل' : 'مش متصل') + ' — من كارت «بوسطة» في «الموقع والبيانات»') : null;
    return h('div', { class: 'card shipco' + (c.active ? '' : ' off'), 'data-shipco': c.id },
      h('div', { class: 'shipco-h' }, logoOf(c, 44), h('div', { class: 'shipco-t' }, h('b', { 'data-shipco-name': '' }, c.name),
        h('div', { class: 'shipco-tags' }, KK.Tag(c.kind === 'api' ? 'success' : 'neutral', c.kind === 'api' ? 'API' : 'يدوي'), c.active ? null : KK.Tag('orange', 'موقوفة'))),
        KK.RowMenu([{ label: 'تعديل', icon: 'sliders', run: () => companyForm(c, redraw) },
          c.builtin ? { label: 'حذف', icon: 'trash', locked: true, hint: 'بوسطة مربوطة بالسيستم — تقدر توقّفها بس' } : { label: 'حذف', icon: 'trash', danger: true, run: () => deleteAsk(c, redraw) }])),
      h('dl', { class: 'kv shipco-kv' },
        h('dt', null, 'لينك التتبع'), h('dd', { dir: c.trackUrl ? 'ltr' : null }, c.trackUrl ? h('a', { href: sample, target: '_blank', rel: 'noopener noreferrer', 'data-shipco-link': '' }, c.trackUrl) : '—'),
        h('dt', null, 'الحساب'), h('dd', { 'data-shipco-account': '' }, c.account)),
      keyLine,
      c.kind === 'api' && c.id === 'bosta' ? cashBox(redraw) : null,
      h('div', { class: 'shipco-f' }, KK.Switch({ id: 'shipco-on-' + c.id, label: c.active ? 'شغّالة' : 'موقوفة', checked: c.active,
        onChange: async (v) => { const r = await SS.setActive(c.id, v); if (!r.ok) KK.toast(r.message, 'error'); else KK.toast(v ? 'اشتغلت «' + c.name + '»' : 'اتوقفت «' + c.name + '»', 'success'); redraw(); } })));
  }

  function view(o) {
    const KK = K(); const SS = S(); const redraw = (o && o.redraw) || (() => {});
    if (!SS) return KK.Empty('بنحمّل…', '');
    if (!SS.ready() && !asked) { asked = true; SS.load().then(() => redraw()); }
    const L = SS.list();
    const body = !SS.ready() ? U().InlineNote({ children: 'بنحمّل شركات الشحن…' })
      : L.length ? h('div', { class: 'shipco-grid', 'data-shipco-grid': '' }, L.map((c) => card(c, o || {}, redraw))) : KK.Empty('مفيش شركات شحن', 'ضيف أول شركة من «+ شركة شحن».');
    return h('div', { 'data-shipco-tab': '', 'data-set-instant': '' },
      KK.Section('شركات الشحن', body, [U().Button({ type: 'primary', size: 'sm', icon: 'plus', label: 'شركة شحن', attrs: { 'data-shipco-add': '' }, onClick: () => companyForm(null, redraw) })],
        { th: false, sub: 'كل شركة: الاسم واللوجو، API أو يدوي، لينك التتبع، والحساب اللي فلوسها بتنزل فيه. القايمة القديمة في «القوائم والحالات» زي ما هي.' }));
  }

  window.IBShipCos = { view, logoFrom, LOGO_SIDE };
})();
