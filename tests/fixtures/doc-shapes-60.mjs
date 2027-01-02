// The 60 documents of brief-SF-022 §7 (22.4): 35 sound and 25 broken or malicious. One list, used twice — by
// tests/domain/doc-shapes.test.mjs on the browser engine and by tools/storefront/doc-ok-sql.mjs to write the SQL test
// that asks shop_doc_ok the same 60 questions. The browser's answer is baked into that file, so the two engines are
// compared on the same documents instead of each being checked against itself.
export function docs() {
  const out = [];
  const base = () => ({ both: { whatsapp: '201000000000' }, en: {}, ar: {} });
  for (let i = 0; i < 35; i++) {
    const d = base();
    if (i % 3 === 0) d.en.hours = 'Sat to Thu';
    if (i % 3 === 1) d.ar.hours = 'السبت للخميس';
    if (i % 5 === 0) d.both.mail = 'hi@ibtekr.club';
    out.push(d);
  }
  const broken = [
    ['both', { whatsapp: 5 }], ['both', { whatsapp: 'x'.repeat(30) }], ['both', { code_channel: '1' }],
    ['both', { extra: true }], ['both', { whatsapp: '' }], ['both', { mail: { a: 1 } }],
    ['both', { phone: ['1'] }], ['both', { whatsapp: null }], ['en', { hours: 12 }], ['ar', { hours: [] }],
    ['en', { secret: 'x' }], ['ar', { hours: 'x'.repeat(700) }], ['both', { whatsapp: true }],
    ['both', { mail: 12 }], ['en', { hours: {} }], ['ar', { hours: true }], ['both', { phone: 5 }],
    ['both', { mail: 'x'.repeat(130) }], ['en', { code_channel: '1' }], ['ar', { wa: '1' }],
    ['both', { 'whats app': '1' }], ['both', { whatsapp: '2'.repeat(21) }], ['en', { hours: ['a'] }],
    ['ar', { hours: false }], ['both', { mail: 'hi@ibtekr.club', code_channel: '1' }]
  ];
  for (const [lang, extra] of broken) {
    const d = base();
    Object.assign(d[lang], extra);
    out.push(d);
  }
  return out;
}
