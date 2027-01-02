// 30.2 — الفورمز الأربعة: خاناتها بالحرف (spec-SF-013 §2b)، وحدودها، وفحصها.
// القاعدة اللي الحارس ده بيحرسها: الصفحة والسيرفر بيقروا نفس الملف، فالحد اللي في الصفحة هو اللي في السيرفر.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(root, 'storefront/lib/form-kinds.js'), 'utf8');
const g = {};
new Function('globalThis', src)(g);
const K = g.IBFormKinds;

test('30.2أ · التلاتة نسخة واحدة بالبايت', () => {
  const one = readFileSync(join(root, 'storefront/lib/form-kinds.js'));
  for (const p of ['supabase/functions/_shared/form-kinds.js', 'app/js/pages/store-lib-form-kinds.js']) {
    assert.ok(one.equals(readFileSync(join(root, p))), p + ' is not the same bytes as storefront/lib/form-kinds.js');
  }
});

test('30.2ب · أربعة أنواع، وخاناتها زي spec-SF-013 §2b بالحرف', () => {
  // الجدول في spec-SF-013 §2b، والنجمة = مطلوبة
  const spec = {
    help: { need: ['first', 'last', 'email', 'phone'], all: ['first', 'last', 'email', 'phone', 'message'] },
    short: { need: ['name', 'email', 'phone'], all: ['name', 'company', 'email', 'phone', 'note'] },
    contact: { need: ['first', 'last', 'email', 'phone'], all: ['first', 'last', 'email', 'phone', 'message'] },
    vendor: {
      need: ['name', 'email', 'phone', 'products', 'photos', 'heard'],
      all: [
        'name',
        'email',
        'phone',
        'brand',
        'social',
        'products',
        'categories',
        'categories_other',
        'photos',
        'heard',
        'message',
      ],
    },
  };
  assert.deepEqual(K.names().sort(), Object.keys(spec).sort());
  for (const [name, want] of Object.entries(spec)) {
    const f = K.fields(name, 'en');
    assert.deepEqual(f.map((x) => x.key), want.all, name + ': the fields are not the spec’s');
    assert.deepEqual(
      f.filter((x) => x.need).map((x) => x.key),
      want.need,
      name + ': the required fields are not the spec’s',
    );
    for (const x of f) assert.ok(x.label, name + '.' + x.key + ' has no English label'); // ok — every field is named
    for (const x of K.fields(name, 'ar')) {
      if (name !== 'vendor') assert.ok(x.label, name + '.' + x.key + ' has no Arabic label'); // ok — the vendor form is English only
    }
  }
  // الحدود اللي البريف بيسميها
  assert.equal(K.LIMITS.name, 60);
  assert.equal(K.LIMITS.email, 120);
  assert.equal(K.LIMITS.link, 300);
  assert.equal(K.LIMITS.message, 2000);
});

test('30.2ج · كل رفض بكواده: فاضية · غلط · طويلة · لينك مش https · اختيار برّه · مفتاح زيادة', () => {
  const ok = { first: 'أحمد', last: 'محمود', email: 'a@b.co', phone: '+201234567890', message: 'هاي' };
  assert.deepEqual(K.check('contact', 'ar', ok), { ok: true, errors: {} });
  assert.equal(K.check('contact', 'ar', { ...ok, first: '   ' }).errors.first, 'empty'); // ok — empty required
  assert.equal(K.check('contact', 'ar', { ...ok, first: 'ا'.repeat(61) }).errors.first, 'long'); // ok — over 60
  assert.equal(K.check('contact', 'ar', { ...ok, email: 'nope' }).errors.email, 'email'); // ok — not an email
  assert.equal(K.check('contact', 'ar', { ...ok, phone: '12' }).errors.phone, 'phone'); // ok — not a phone
  assert.equal(K.check('contact', 'ar', { ...ok, zzz: 'x' }).errors.zzz, 'extra'); // ok — a key outside the form
  const vendor = {
    name: 'س',
    email: 'a@b.co',
    phone: '+201234567890',
    products: '1-15',
    photos: 'yes',
    heard: 'friend',
  };
  assert.deepEqual(K.check('vendor', 'en', vendor), { ok: true, errors: {} });
  assert.equal(K.check('vendor', 'en', { ...vendor, social: 'http://x.com' }).errors.social, 'link'); // ok — https only
  assert.equal(K.check('vendor', 'en', { ...vendor, products: '999' }).errors.products, 'choice'); // ok — outside the choices
  assert.equal(K.check('vendor', 'ar', vendor).errors.form, 'lang'); // ok — the vendor form is English only
  assert.equal(K.check('nope', 'en', vendor).errors.form, 'kind'); // ok — an unknown form
});

test('30.2د · نص الطلب من خاناته بس، وبلغة الفورم', () => {
  const text = K.words('vendor', 'en', {
    name: 'Sara',
    email: 'a@b.co',
    phone: '+201234567890',
    products: '16-40',
    categories: ['decor', 'kids'],
    photos: 'yes',
    heard: 'tiktok',
    zzz: 'should not appear',
  });
  assert.ok(text.includes('Number of products: 16–40')); // ok — the choice is written as its label
  assert.ok(text.includes('Decor، Kids')); // ok — the checks are written as their labels
  assert.ok(!text.includes('zzz') && !text.includes('should not appear')); // ok — a key outside the form never reaches the text
  assert.ok(
    !/https?:\/\//.test(
      K.words('contact', 'ar', {
        first: 'أ',
        last: 'ب',
        email: 'a@b.co',
        phone: '+201234567890',
        message: 'شوف https://x.com',
      }).split('رسالتك')[0],
    ),
  ); // ok — no link in the fixed part
  assert.equal(K.links('a https://x.com b www.y.com'), 2); // ok — the count is real
});
