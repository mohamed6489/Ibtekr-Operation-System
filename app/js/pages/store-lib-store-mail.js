// نسخة الشاشة من storefront/lib/store-mail.js — ملف واحد بيلف نفسه، عشان مايسرّبش أسماء عامة
// (KINDS وVARS كانوا بيتعارضوا مع ملفات تانية، والملف كان بيفشل قبل ما يعرّف window.IBStoreMail).
(function () {
  'use strict';
  // store-mail.js — الإيميل من الأوردر والكلام (brief-SF-027 §2). صافي: بياخد أوردر + كلمات + عنوان الموقع،
  // وبيرجّع { subject, html, text }. مفيش شبكة ولا وقت هنا، فالتست بيمسك كل حاجة.
  // القاعدة اللي بتحمي: **كل** قيمة بتتـescape، واللينكات من SITE بس، ومفيش شارع ولا تليفون في الإيميل.

  const esc = (v) =>
    String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const money = (n) => {
    const v = Number(n);
    if (!Number.isFinite(v)) return '';
    const s = String(Math.round(v));
    const withCommas = s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return withGap(withCommas) + ' EGP';
  };
  // الأرقام في العربي بتتقرا من الشمال لليمين: الأرقام لوحدها في <bdi> جوه النص العربي
  const withGap = (t) => '<bdi dir="ltr">' + t + '</bdi>';

  const oneLine = (s, most = 150) =>
    String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, most);

  const KINDS = ['placed', 'confirmed', 'shipped', 'done', 'cancelled', 'refunded'];

  // المتغيّرات المسموحة في كلام اللوحة — قايمة مكتوبة، مش أي مفتاح
  // القايمة المكتوبة زي ما هي في brief §2 (ستة، وآخر اتنين في نفس السطر): {الاسم} · {رقم_الأوردر} · {الإجمالي} ·
  // {وقت_التوصيل} · {رقم_التتبع} · {رابط_المتابعة}. غيرها مرفوض وقت الحفظ.
  const VARS = ['{الاسم}', '{رقم_الأوردر}', '{الإجمالي}', '{وقت_التوصيل}', '{رقم_التتبع}', '{رابط_المتابعة}'];

  /**
   * يبني رسالة واحدة.
   * @param {object} o `{ kind, order, words, site, lang }` — `words` كلام اللوحة باللغتين.
   * @returns {{subject: string, html: string, text: string}}
   */
  function build(o) {
    const kind = KINDS.includes(o && o.kind) ? o.kind : 'placed';
    const order = (o && o.order) || {};
    const site = String((o && o.site) || '').replace(/\/+$/, '');
    const lang = (o && o.lang) === 'ar' ? 'ar' : 'en';
    const words = ((o && o.words) || {})[lang] || {};
    const rtl = lang === 'ar';
    const first = String(order.first || (order.to && order.to.name) || '').trim().split(/\s+/)[0] || '';
    const number = String(order.number || '');
    const sums = order.sums || {};
    const total = sums.total;
    const token = String(order.key || '');
    const link = site + (rtl ? '/ar' : '') + '/checkout/order-received/' + encodeURIComponent(number) + '/' +
      (token ? '#t=' + encodeURIComponent(token) : '');
    const when = String(order.eta == null ? '' : order.eta);
    const tracking = String(order.tracking == null ? '' : order.tracking);
    const fill = (t) =>
      oneLine(t, 400).replace(/\{الاسم\}/g, first).replace(/\{رقم_الأوردر\}/g, number)
        .replace(/\{الإجمالي\}/g, String(total == null ? '' : total)).replace(/\{وقت_التوصيل\}/g, when)
        .replace(/\{رقم_التتبع\}/g, tracking).replace(/\{رابط_المتابعة\}/g, link);

    const subject = oneLine(fill(words.subject || ''), 150) || oneLine((rtl ? 'أوردر ' : 'Order ') + number, 150);
    const lead = fill(words.lead || '');
    const cta = oneLine(words.cta || (rtl ? 'تابع طلبك' : 'Track your order'), 60);

    // الصورة عنوان كامل وليها alt (brief §2) — الوصف للاسم، والعنوان من SITE لو نسبي
    const picture = (l) => {
      const raw = String((l.pic && (l.pic.src || l.pic.url)) || '');
      if (!raw) return '';
      const src = /^https?:/i.test(raw) ? raw : site + (raw.charAt(0) === '/' ? raw : '/' + raw);
      return '<img src="' + esc(src) + '" alt="' + esc((l.pic && l.pic.alt) || l.name || '') + '"' +
        ' width="72" style="width:72px;max-width:100%;height:auto;border:0;vertical-align:top">';
    };
    const lines = (order.lines || []).map((l) => {
      const picked = (l.picked || []).map((p) => esc(p.label) + ': ' + esc(p.value)).join(' · ');
      return '<tr><td style="padding:8px 0;border-bottom:1px solid #eee">' +
        picture(l) +
        '<div style="font-weight:600">' + esc(l.name) + '</div>' +
        (picked ? '<div style="color:#666;font-size:13px">' + picked + '</div>' : '') +
        '<div style="color:#666;font-size:13px">×' + esc(l.qty) + ' — ' + money(l.sum) + '</div></td></tr>';
    }).join('');

    const to = order.to || {};
    const where = [to.state, to.city].filter(Boolean).map(esc).join(' · '); // المحافظة والمنطقة بس — مفيش شارع
    const sumsRow = (label, value) => (value == null ? '' : '<tr><td style="color:#666">' + esc(label) + '</td>' +
      '<td style="text-align:end">' + money(value) + '</td></tr>');

    const html = '<!doctype html><html' + (rtl ? ' dir="rtl" lang="ar"' : ' lang="en"') +
      '><body style="margin:0;background:#f6f6f6">' +
      '<table role="presentation" width="600" style="width:600px;max-width:100%;margin:0 auto;background:#fff;font-family:Arial,sans-serif">' +
      '<tr><td style="padding:24px">' +
      '<h1 style="font-size:20px;margin:0 0 8px">' + esc(subject) + '</h1>' +
      (lead ? '<p style="margin:0 0 16px;color:#333">' + esc(lead) + '</p>' : '') +
      '<p style="margin:0 0 16px;color:#666">' + esc(rtl ? 'أوردر رقم ' : 'Order ') + withGap(esc(number)) + '</p>' +
      '<table role="presentation" width="100%" style="width:100%">' + lines + '</table>' +
      '<table role="presentation" width="100%" style="width:100%;margin-top:12px">' +
      sumsRow(rtl ? 'البضاعة' : 'Goods', sums.goods) + sumsRow(rtl ? 'الشحن' : 'Shipping', sums.ship) +
      sumsRow(rtl ? 'الخصم' : 'Discount', sums.off ? -Math.abs(sums.off) : null) +
      sumsRow(rtl ? 'الإجمالي' : 'Total', total) +
      '</table>' +
      (where
        ? '<p style="margin:16px 0 0;color:#666">' + esc(rtl ? 'التوصيل إلى ' : 'Delivering to ') + where + '</p>'
        : '') +
      '<p style="margin:24px 0 0"><a href="' + esc(link) +
      '" style="display:inline-block;padding:12px 20px;background:#111;color:#fff;text-decoration:none">' + esc(cta) +
      '</a></p>' +
      '</td></tr></table></body></html>';

    const text = [subject, '', lead, '', (rtl ? 'أوردر رقم ' : 'Order ') + number]
      .concat(
        (order.lines || []).map((l) =>
          '- ' + String(l.name || '') + ' ×' + String(l.qty || '') + ' — ' + String(l.sum == null ? '' : l.sum)
        ),
      )
      .concat(total == null ? [] : ['', (rtl ? 'الإجمالي ' : 'Total ') + total])
      .concat(
        where ? ['', (rtl ? 'التوصيل إلى ' : 'Delivering to ') + [to.state, to.city].filter(Boolean).join(' · ')] : [],
      )
      .concat(['', link]).join('\n');

    return { subject, html, text };
  }

  /**
   * كلام نوع واحد من مستند «إيميلات الأوردر» — **نفس** اللي المُرسِل بيقراه، عشان المعاينة والرسالة مايفترقوش.
   * @param {object} doc المستند `{ar:{...},en:{...}}` كما هو في `shop_docs.live`.
   * @param {string} kind واحد من الستة.
   * @param {string} lang `ar` أو `en`.
   * @returns {{subject: string, lead: string, cta: string, on: boolean}}
   */
  function wordsFor(doc, kind, lang) {
    const o = ((doc || {})[lang === 'en' ? 'en' : 'ar']) || {};
    return {
      subject: o[kind + '_subject'] || '',
      lead: o[kind + '_lead'] || '',
      cta: o[kind + '_cta'] || '',
      on: o[kind + '_on'] !== false,
    };
  }

  /** الأوردر الوهمي اللي الشاشة بتعرض عليه — فيه تخصيص وصورة وخصم، زي 27.1. */
  const PREVIEW_ORDER = {
    number: '231045',
    first: 'سلمى',
    key: '6f1c2b7e-1111-4222-8333-944455556666',
    eta: 'الخميس 8 يناير',
    tracking: 'BOSTA-9911',
    lines: [{ name: 'كرسي كتان بقوائم خشب', qty: 2, sum: 5300, picked: [{ label: 'اللون', value: 'بيج' }] }],
    sums: { goods: 5300, ship: 150, off: 530, total: 4920 },
    to: { state: 'القاهرة', city: 'المعادي' },
  };

  /**
   * المعاينة: **نفس `build` بالحرف** على أوردر وهمي، و`srcDoc` جاهز لإطار `sandbox` فاضي.
   * مفيش رندر تاني هنا — لو المعاينة والرسالة يفترقوا، المعاينة وعد الشاشة مش بتقدر تحققه.
   * @param {object} o `{ kind, lang, words, site }`.
   * @returns {{html: string, sandbox: string}} الـ`html` هو `srcDoc`، و`sandbox` فاضي = إطار خامل.
   */
  function preview(o) {
    const lang = (o && o.lang) === 'en' ? 'en' : 'ar';
    const html = build({
      kind: o && o.kind,
      order: PREVIEW_ORDER,
      words: { [lang]: (o && o.words) || {} },
      site: (o && o.site) || '',
      lang,
    }).html;
    return { html, sandbox: '' };
  }

  {
    KINDS, VARS;
  }
  const IBStoreMail = { build, KINDS, VARS, esc, money, wordsFor, preview, PREVIEW_ORDER };
  window.IBStoreMail = IBStoreMail;
})();
