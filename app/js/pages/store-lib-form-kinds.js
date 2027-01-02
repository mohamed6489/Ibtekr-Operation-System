// الفورمز الأربعة: خاناتها وحدودها بالحرف (spec-SF-013 §2b)، وفحصها — ملف واحد للصفحة والسيرفر
// (storefront/lib/form-kinds.js = supabase/functions/_shared/form-kinds.js، ونفس البايتات في اللوحة
// app/js/pages/store-lib-form-kinds.js؛ التست بيقارن التلاتة). الصفحة بترسم منه، والسيرفر بيرفض منه،
// فالحد اللي في الصفحة هو نفسه اللي في السيرفر مش نسخة تانية منه.
//
// مفيش نص جاهز هنا غير اللي الزبون بيقراه: أسماء الخانات بالعربي والإنجليزي. حدود الطول أرقام،
// والفحص بيرجّع كود مش جملة — الجملة بتتكتب في مكانها اللي بيترجم (اللوحة/الصفحة).
(function (root) {
  'use strict';
  const LIMITS = { name: 60, email: 120, phone: 20, link: 300, words: 200, message: 2000 };
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHONE = /^\+?[0-9]{10,15}$/;

  // الخانات: النوع بيقول إزاي تترسم وإزاي تتفحص. `need` معناها مطلوبة.
  const KINDS = {
    help: {
      ar: 'مساعدة',
      en: 'Help',
      role: 'cs',
      fields: [
        { key: 'first', t: 'words', need: true, ar: 'الاسم الأول', en: 'First name', max: LIMITS.name },
        { key: 'last', t: 'words', need: true, ar: 'اسم العيلة', en: 'Last name', max: LIMITS.name },
        { key: 'email', t: 'email', need: true, ar: 'الإيميل', en: 'Email' },
        { key: 'phone', t: 'phone', need: true, ar: 'التليفون', en: 'Phone' },
        { key: 'message', t: 'message', ar: 'رسالتك', en: 'Your message' },
      ],
    },
    short: {
      ar: 'تواصل سريع',
      en: 'Short',
      role: 'cs',
      fields: [
        { key: 'name', t: 'words', need: true, ar: 'الاسم', en: 'Name', max: LIMITS.name },
        { key: 'company', t: 'words', ar: 'الشركة', en: 'Company', max: LIMITS.name },
        { key: 'email', t: 'email', need: true, ar: 'الإيميل', en: 'Email' },
        { key: 'phone', t: 'phone', need: true, ar: 'التليفون', en: 'Phone' },
        { key: 'note', t: 'message', ar: 'ملاحظة', en: 'Note' },
      ],
    },
    contact: {
      ar: 'تواصل',
      en: 'Contact',
      role: 'cs',
      fields: [
        { key: 'first', t: 'words', need: true, ar: 'الاسم الأول', en: 'First name', max: LIMITS.name },
        { key: 'last', t: 'words', need: true, ar: 'اسم العيلة', en: 'Last name', max: LIMITS.name },
        { key: 'email', t: 'email', need: true, ar: 'الإيميل', en: 'Email' },
        { key: 'phone', t: 'phone', need: true, ar: 'التليفون', en: 'Phone' },
        { key: 'message', t: 'message', ar: 'رسالتك', en: 'Your message' },
      ],
    },
    // فورم المبتكر إنجليزي بس، ولينك العقد بيتساب على عنوانه (من اللوحة: forms.contract)
    vendor: {
      ar: 'انضمام مبتكر',
      en: 'Vendor',
      role: 'vendors_followup',
      en_only: true,
      fields: [
        { key: 'name', t: 'words', need: true, ar: 'الاسم', en: 'Name', max: LIMITS.name },
        { key: 'email', t: 'email', need: true, ar: 'الإيميل', en: 'Email' },
        { key: 'phone', t: 'phone', need: true, ar: 'التليفون', en: 'Phone', hold: '+20XXXXXXXXXXX' },
        { key: 'brand', t: 'words', ar: 'اسم البراند', en: 'Brand', max: LIMITS.name },
        { key: 'social', t: 'link', ar: 'لينك السوشيال', en: 'Social link' },
        {
          key: 'products',
          t: 'choice',
          need: true,
          ar: 'عدد المنتجات',
          en: 'Number of products',
          choices: [
            { v: '1-15', ar: '1–15', en: '1–15' },
            { v: '16-40', ar: '16–40', en: '16–40' },
            { v: '41-70', ar: '41–70', en: '41–70' },
            { v: '71-100', ar: '71–100', en: '71–100' },
            { v: '100+', ar: 'أكتر من 100', en: 'More than 100' },
          ],
        },
        {
          key: 'categories',
          t: 'checks',
          ar: 'الأقسام',
          en: 'Categories',
          choices: [
            { v: 'decor', ar: 'ديكور', en: 'Decor' },
            { v: 'lighting', ar: 'إضاءة', en: 'Lighting' },
            { v: 'furniture', ar: 'أثاث', en: 'Furniture' },
            { v: 'textiles', ar: 'منسوجات', en: 'Textiles' },
            { v: 'kitchenware', ar: 'أدوات مطبخ', en: 'Kitchenware' },
            { v: 'fashion', ar: 'موضة', en: 'Fashion' },
            { v: 'kids', ar: 'أطفال', en: 'Kids' },
            { v: 'other', ar: 'تاني', en: 'Other' },
          ],
        },
        { key: 'categories_other', t: 'words', ar: 'أقسام تانية', en: 'Other categories', max: LIMITS.words },
        {
          key: 'photos',
          t: 'choice',
          need: true,
          ar: 'عندك صور؟',
          en: 'Photos',
          choices: [
            { v: 'yes', ar: 'أيوه', en: 'Yes' },
            { v: 'no', ar: 'لأ', en: 'No' },
          ],
        },
        {
          key: 'heard',
          t: 'choice',
          need: true,
          ar: 'عرفت عننا منين؟',
          en: 'Heard from',
          choices: [
            { v: 'facebook', ar: 'فيسبوك', en: 'Facebook' },
            { v: 'instagram', ar: 'إنستجرام', en: 'Instagram' },
            { v: 'youtube', ar: 'يوتيوب', en: 'YouTube' },
            { v: 'tiktok', ar: 'تيك توك', en: 'TikTok' },
            { v: 'friend', ar: 'صاحب', en: 'Friend' },
            { v: 'others', ar: 'تاني', en: 'Others' },
          ],
        },
        { key: 'message', t: 'message', ar: 'رسالتك', en: 'Your message' },
      ],
    },
  };

  const names = () => Object.keys(KINDS);
  const kind = (name) => (Object.prototype.hasOwnProperty.call(KINDS, name) ? KINDS[name] : null);
  const lang = (v) => (v === 'ar' ? 'ar' : 'en');
  /** الخانات اللي بتترسم للفورم ده باللغة دي. */
  const fields = (name, lg) => {
    const k = kind(name);
    if (!k) return [];
    return k.fields.map((f) => ({
      key: f.key,
      t: f.t,
      need: !!f.need,
      label: f[lang(lg)],
      max: f.max || null,
      hold: f.hold || null,
      choices: f.choices ? f.choices.map((c) => ({ v: c.v, label: c[lang(lg)] })) : null,
    }));
  };

  const one = (f, raw) => {
    const v = typeof raw === 'string' ? raw.trim() : raw == null ? '' : String(raw).trim();
    if (!v) return f.need ? 'empty' : '';
    if (f.t === 'words') return v.length > (f.max || LIMITS.words) ? 'long' : '';
    if (f.t === 'message') return v.length > LIMITS.message ? 'long' : '';
    if (f.t === 'email') return v.length > LIMITS.email ? 'long' : EMAIL.test(v) ? '' : 'email';
    if (f.t === 'phone') {
      const digits = v.replace(/[\s-]/g, '');
      if (digits.length > LIMITS.phone) return 'long';
      return PHONE.test(digits) ? '' : 'phone';
    }
    if (f.t === 'link') {
      if (v.length > LIMITS.link) return 'long';
      // اللينك لازم https، واللي مش كده بيترفض — لينك متنكر في «رابط السوشيال» مايتعرضش كلينك (brief §5)
      return /^https:\/\/[^\s]+$/i.test(v) ? '' : 'link';
    }
    if (f.t === 'choice') return (f.choices || []).some((c) => c.v === v) ? '' : 'choice';
    return '';
  };

  /**
   * فحص الفورم كله: بيرجّع `{ ok, errors }`، و`errors[الخانة]` كود مش جملة.
   * أي مفتاح مش من خانات الفورم = `extra` (الطلب مابيتقبلش زيادة على شكله).
   */
  const check = (name, lg, values) => {
    const k = kind(name);
    if (!k) return { ok: false, errors: { form: 'kind' } };
    if (k.en_only && lang(lg) === 'ar') return { ok: false, errors: { form: 'lang' } };
    const v = values != null && typeof values === 'object' ? values : {};
    const errors = {};
    const known = new Set(k.fields.map((f) => f.key));
    for (const key of Object.keys(v)) if (!known.has(key)) errors[key] = 'extra';
    for (const f of k.fields) {
      if (f.t === 'checks') {
        const arr = Array.isArray(v[f.key]) ? v[f.key] : v[f.key] ? [v[f.key]] : [];
        const ok = arr.every((x) => (f.choices || []).some((c) => c.v === x));
        if (!ok) errors[f.key] = 'choice';
        else if (f.need && !arr.length) errors[f.key] = 'empty';
        continue;
      }
      const why = one(f, v[f.key]);
      if (why) errors[f.key] = why;
    }
    return { ok: Object.keys(errors).length === 0, errors };
  };

  /** النص اللي بيتحفظ في الطلب: كل خانة بسطر، بلغة الفورم، من غير أي مفتاح زيادة. */
  const words = (name, lg, values) => {
    const k = kind(name);
    if (!k) return '';
    const v = values != null && typeof values === 'object' ? values : {};
    const out = [];
    for (const f of k.fields) {
      const raw = v[f.key];
      if (raw == null || raw === '' || (Array.isArray(raw) && !raw.length)) continue;
      const val = Array.isArray(raw)
        ? raw.map((x) => ((f.choices || []).find((c) => c.v === x) || {})[lang(lg)] || x).join('، ')
        : (f.t === 'choice' ? ((f.choices || []).find((c) => c.v === raw) || {})[lang(lg)] || raw : raw);
      out.push(f[lang(lg)] + ': ' + val);
    }
    return out.join('\n');
  };

  /** لينكات في نص حر: أكتر من لينكين = human (brief §2). */
  const links = (text) => (String(text || '').match(/https?:\/\/|www\./gi) || []).length;

  root.IBFormKinds = { KINDS, LIMITS, names, kind, fields, check, words, links };
})(typeof globalThis !== 'undefined' ? globalThis : this);
