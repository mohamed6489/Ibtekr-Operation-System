// 30.4 — الفورم على الصفحة: 12 رسالة خبيثة بتتعرض كلام، والتوكن بيتسكّ على السيرفر، والفخ موجود.
import test from 'node:test';
import assert from 'node:assert/strict';
import { form } from '../../storefront/ui/blocks/form.js';
import { stampForms, tokenText } from '../../storefront/server/form-stamp.js';
import '../../storefront/lib/form-token.js';

const T = globalThis.IBFormToken;
const SECRET = 'test-secret-not-real';
const PATH = '/ar/contact/';

/** 12 رسالة خبيثة: كل واحدة لازم تطلع كلام، مش HTML. */
const HOSTILE = [
  '<script>alert(1)</script>',
  '"><img src=x onerror=alert(1)>',
  "' onmouseover='alert(1)",
  '<svg/onload=alert(1)>',
  '</textarea><script>x</script>',
  'javascript:alert(1)',
  '<iframe src=//evil.example></iframe>',
  '{{7*7}}',
  '${alert(1)}',
  '<a href="https://evil.example">اضغط</a>',
  '<style>body{display:none}</style>',
  '&lt;script&gt;alert(1)&lt;/script&gt;',
];

test('30.4 · 12 رسالة خبيثة بتتعرض كلام — مفيش وسم جديد بيتفتح', () => {
  for (const bad of HOSTILE) {
    const html = form({ kind: 'form', form: 'contact', title: bad }, 'ar');
    assert.ok(html.includes('data-form-kind="contact"')); // ok — the form is drawn
    // اللي اتكتب في العنوان لازم يطلع كلام: مفيش `<` واحدة جوه العنوان غير اللي البلوك كتبها بنفسه
    const inner = html.slice(html.indexOf('<h2'), html.indexOf('</h2>')).replace('<h2 class="sf-h2">', '');
    assert.ok(!inner.includes('<'), 'a tag from the message survived: ' + inner); // ok — every `<` became &lt;
    assert.ok(inner.includes('&lt;') || !/[<>]/.test(bad), 'the message was dropped instead of shown: ' + inner); // ok — it is shown, escaped
  }
});

test('30.4ب · كل نوع بيرسم خاناته، وفيه فخ وخانة توكن', () => {
  for (const kind of ['help', 'short', 'contact', 'vendor']) {
    const html = form({ kind: 'form', form: kind }, kind === 'vendor' ? 'en' : 'ar');
    assert.ok(html.includes(`data-form-kind="${kind}"`)); // ok — the kind is on the form
    assert.ok(html.includes('data-form-token')); // ok — the token slot is there
    assert.ok(html.includes('name="f-web"')); // ok — the honeypot
    assert.ok(html.includes('<noscript')); // ok — the fallback for no JavaScript
  }
  const vendor = form({ kind: 'form', form: 'vendor' }, 'en');
  assert.ok(
    vendor.includes('name="products"') && vendor.includes('name="categories"') && vendor.includes('name="heard"'),
  ); // ok — the vendor fields from the spec
  assert.ok(!vendor.includes('name="first"')); // ok — the vendor form is not the contact form
});

test('30.4ج · التوكن بيتسكّ في الرد، والدالة بتقبله؛ ومن غير سر بيفضل فاضي', async () => {
  const html = form({ kind: 'form', form: 'contact' }, 'ar');
  const stamped = await stampForms(html, { secret: SECRET, path: PATH, now: 1_800_000_000 });
  const value = /name="f-token" data-form-token value="([^"]*)"/.exec(stamped)[1];
  assert.ok(value.length > 20); // ok — the slot is filled
  const [t, nonce, sig] = value.split('|');
  const ok = await T.verify(SECRET, { path: PATH, token: { t: Number(t), nonce, sig }, now: 1_800_000_010 });
  assert.equal(ok.ok, true); // ok — the function accepts what the Worker minted
  const other = await T.verify(SECRET, { path: '/ar/help/', token: { t: Number(t), nonce, sig }, now: 1_800_000_010 });
  assert.equal(other.why, 'sig'); // ok — the token is bound to its page
  const none = await stampForms(html, { secret: '', path: PATH, now: 1_800_000_000 });
  assert.ok(none.includes('value=""')); // ok — no secret, no token: the function will refuse it
  assert.equal(tokenText({ t: 1, nonce: 'n', sig: 's' }), '1|n|s');
});

test('30.4د · من غير JavaScript: واتساب وإيميل الموقع', () => {
  globalThis.IBSiteContact = { whatsapp: '+20 100 000 0000', mail: 'hello@ibtekr.club' };
  const html = form({ kind: 'form', form: 'help' }, 'ar');
  assert.ok(html.includes('https://wa.me/201000000000')); // ok — the number is a link, digits only
  assert.ok(html.includes('mailto:hello@ibtekr.club')); // ok — the email is a link
  assert.ok(html.includes('الفورم محتاج JavaScript')); // ok — the visitor is told why
  delete globalThis.IBSiteContact;
  const bare = form({ kind: 'form', form: 'help' }, 'ar');
  assert.ok(bare.includes('<noscript') && !bare.includes('wa.me')); // ok — no contact, no invented link
});
