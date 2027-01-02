// store-mail: المحتوى من الأوردر — الإسكيب، ومفيش شارع ولا تليفون، والموضوع سطر واحد.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, KINDS, preview, PREVIEW_ORDER, VARS, wordsFor } from '../../storefront/lib/store-mail.js';

const SITE = 'https://ibtekr.club';
const words = {
  ar: { subject: 'طلبك {رقم_الأوردر} وصلنا', lead: 'أهلاً {الاسم} — {وقت_التوصيل}', cta: 'تابع طلبك' },
  en: { subject: 'Your order {رقم_الأوردر}', lead: 'Hi {الاسم} — {وقت_التوصيل}', cta: 'Track your order' },
};
const previewOrder = {
  number: '231045',
  first: 'سلمى',
  key: '6f1c2b7e-1111-4222-8333-944455556666',
  eta: 'الخميس 8 يناير',
  tracking: 'BOSTA-9911',
  lines: [{ name: 'كرسي كتان', qty: 2, sum: 5300, picked: [{ label: 'اللون', value: 'بيج' }] }],
  sums: { goods: 5300, ship: 150, off: 530, total: 4920 },
  to: { state: 'القاهرة', city: 'المعادي' },
};
const order = {
  number: '231045',
  first: 'سلمى',
  status: 'processing',
  lines: [{ name: 'كرسي', qty: 2, sum: 5300, picked: [{ label: 'اللون', value: 'بيج' }] }],
  sums: { goods: 5300, ship: 150, off: 530, total: 4920 },
  to: { name: 'سلمى محمود', phone: '01012345678', state: 'القاهرة', city: 'المعادي', street: '12 شارع النيل، الدور 3' },
};

test('27.3 · the mail carries no street and no phone, whatever the order holds', () => {
  for (const lang of ['ar', 'en']) {
    const m = build({ kind: 'placed', order, words, site: SITE, lang });
    assert.ok(!m.html.includes('شارع النيل'), 'street leaked into ' + lang); // ok — the street is not in the mail
    assert.ok(!m.text.includes('شارع النيل'));
    assert.ok(!m.html.includes('01012345678'), 'phone leaked into ' + lang); // ok — no phone either
    assert.ok(!m.text.includes('01012345678'));
    assert.ok(m.html.includes('القاهرة')); // المحافظة والمنطقة بس
  }
});

test('27.4 · a hostile name or subject is escaped, and the subject stays one line of 150', () => {
  const evil = [
    '<script>alert(1)</script>',
    '"><img src=x onerror=alert(1)>',
    'javascript:alert(1)',
    '<a href="https://evil.test">x</a>',
    'a\r\nBcc: x@evil.test',
    'x'.repeat(400),
  ];
  for (const bad of evil) {
    const m = build({
      kind: 'placed',
      order: { ...order, first: bad, lines: [{ name: bad, qty: 1, sum: 10 }] },
      words: { ar: { ...words.ar, subject: bad } },
      site: SITE,
      lang: 'ar',
    });
    assert.ok(!m.html.includes('<script'), 'script tag survived'); // ok — escaped
    assert.ok(!/<img/i.test(m.html.replace(/<img/gi, (x) => x)), 'raw img survived');
    assert.ok(!m.subject.includes('\n') && !m.subject.includes('\r'), 'the subject has a newline'); // ok — one line
    assert.ok(m.subject.length <= 150, 'the subject is longer than 150'); // ok — one line of 150
    assert.ok(!m.html.includes('evil.test">'), 'an outside link was rendered as a link');
  }
});

test('27.4b · every link in the mail points at our own site', () => {
  const m = build({
    kind: 'placed',
    order: { ...order, to: { ...order.to, state: '"><a href="https://evil.test">x</a>' } },
    words,
    site: SITE,
    lang: 'ar',
  });
  const links = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1]);
  assert.ok(links.length > 0);
  for (const l of links) assert.ok(l.startsWith(SITE), 'a link left the site: ' + l); // ok — links come from SITE only
});

test('27.2b · the six kinds and the written variables are a closed list', () => {
  assert.deepEqual(KINDS, ['placed', 'confirmed', 'shipped', 'done', 'cancelled', 'refunded']); // ok — six, no more
  assert.deepEqual(VARS, ['{الاسم}', '{رقم_الأوردر}', '{الإجمالي}', '{وقت_التوصيل}', '{رقم_التتبع}', '{رابط_المتابعة}']); // ok — a written list of six variables, as brief §2 names them
});

test('27.1b · the line picture is a full address with alt, and the button carries the order key', () => {
  const withPic = {
    ...order,
    key: '6f1c2b7e-1111-4222-8333-944455556666',
    eta: 'الخميس 8 يناير',
    tracking: 'BOSTA-9911',
    lines: [{
      name: 'كرسي',
      qty: 1,
      sum: 5300,
      pic: { src: '/img/p/chair.jpg', alt: 'كرسي خشب' },
      picked: [{ label: 'اللون', value: 'بيج' }],
    }],
  };
  for (const lang of ['ar', 'en']) {
    const w = {
      [lang]: {
        subject: 'طلبك {رقم_الأوردر}',
        lead: 'تتبع: {رقم_التتبع} — {وقت_التوصيل}',
        cta: 'تابع',
        on: true,
        link: '{رابط_المتابعة}',
      },
    };
    const m = build({ kind: 'placed', order: withPic, words: { ...words, ...w }, site: SITE, lang });
    const img = /<img src="([^"]+)" alt="([^"]*)"/.exec(m.html);
    assert.ok(img, 'no picture in the ' + lang + ' mail'); // ok — the line's picture is in the mail
    assert.ok(img[1].startsWith(SITE + '/'), 'the picture is not a full address: ' + img[1]); // ok — a full address
    assert.equal(img[2], 'كرسي خشب'); // ok — the picture has its alt
    const href = /href="([^"]+)"/.exec(m.html)[1];
    assert.ok(href.endsWith('#t=6f1c2b7e-1111-4222-8333-944455556666'), 'the button has no key: ' + href); // ok — the button carries the key
    assert.ok(m.subject.includes('231045')); // ok — {رقم_الأوردر} was filled
    assert.ok(m.html.includes('الخميس 8 يناير')); // ok — {وقت_التوصيل} was filled
    assert.ok(!m.html.includes('{'), 'a variable was sent literally: ' + lang); // ok — nothing left unfilled
    assert.ok(m.html.includes('BOSTA-9911'), '{رقم_التتبع} was not filled'); // ok — the tracking number fills
  }
});

test('27.1e · the preview is the same build the sender uses, on a dummy order, in an inert frame', () => {
  const doc = {
    ar: Object.fromEntries(KINDS.map((k) => [k, { subject: 'موضوع ' + k, lead: 'جملة ' + k, cta: 'زرار', on: true }])),
    en: Object.fromEntries(
      KINDS.map((k) => [k, { subject: 'subject ' + k, lead: 'lead ' + k, cta: 'button', on: true }]),
    ),
  };
  for (const lang of ['ar', 'en']) {
    for (const kind of KINDS) {
      const words = wordsFor(doc, kind, lang);
      const p = preview({ kind, lang, words, site: SITE });
      const sent = build({ kind, order: PREVIEW_ORDER, words: { [lang]: words }, site: SITE, lang });
      assert.equal(p.html, sent.html); // ok — the preview IS the email, byte for byte
      assert.equal(p.sandbox, ''); // ok — an inert frame: no scripts, no same-origin
      assert.ok(p.html.includes(words.subject)); // ok — the panel's words reach the preview
      assert.ok(p.html.includes('{') === false); // ok — nothing left unfilled
    }
  }
});
