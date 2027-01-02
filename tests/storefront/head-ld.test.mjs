// 29.3ب · 29.4 — الـJSON-LD **زي ما بيطلع على الصفحة**: بيتقرا تاني بـJSON.parse، والقيمة بترجع بحرفها،
// وكل نوع صفحة عنده العدد الصح من كل `@type` (مش بلوك زيادة ولا ناقص).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headBits } from '../../storefront/ui/head.js';
import { articleLd, productLd } from '../../storefront/lib/ld.js';

const site = { site: 'https://ibtekr.club', name: 'ابتكر', icon: '/i.png' };
const render = (kind, extra = {}) =>
  headBits({ page: { title: 'صفحة', kind, ...extra }, site, lang: 'ar', url: 'https://ibtekr.club/ar/x/' });

/** البلوك اللي في الـHTML، وقرايته زي ما جوجل بيقراه. */
function blockOf(html) {
  const at = html.indexOf('<script type="application/ld+json">');
  assert.ok(at >= 0, 'no ld+json block');
  const start = at + '<script type="application/ld+json">'.length;
  const end = html.indexOf('</script>', start);
  assert.ok(end > start, 'the block never closes');
  return { text: html.slice(start, end), data: JSON.parse(html.slice(start, end)) };
}

const typesOf = (data) => (data['@graph'] || [data]).map((one) => one && one['@type']);

test('29.3ب · كل صفحة: WebSite وWebPage مرة واحدة، ومفيش Product على غير صفحة المنتج', () => {
  for (const kind of ['home', 'shop', 'page', 'cart', 'thanks']) {
    const { data } = blockOf(render(kind));
    const types = typesOf(data);
    assert.equal(types.filter((t) => t === 'WebSite').length, 1, kind + ' WebSite');
    assert.equal(types.filter((t) => t === 'WebPage').length, 1, kind + ' WebPage');
    assert.equal(types.filter((t) => t === 'Product').length, 0, kind + ' Product'); // ok — none where none belongs
  }
});

test('29.3ب · المنتج: Product مرة واحدة بس، والمقال: Article مرة واحدة', () => {
  const prod = productLd({
    product: { name: 'شاحن', sku: 'S' },
    url: 'https://ibtekr.club/product/c/',
    offers: [{ price: 250 }],
  });
  const one = typesOf(blockOf(render('product', { ld: prod })).data).filter((t) => t === 'Product');
  assert.equal(one.length, 1); // ok — exactly one Product block
  const art = articleLd({ page: { title: 'مقال', published: '2027-01-01T09:00:00Z' }, url: '/post/x/', lang: 'ar' });
  const posts = typesOf(blockOf(render('post', { ld: art })).data).filter((t) => t === 'Article');
  assert.equal(posts.length, 1);
});

test('29.3ب · الاسم اللي فيه `</script>` بيرجع بحرفه بعد القراية (ومفيش هروب مزدوج)', () => {
  const evil = '</script><b>اسم</b>&';
  const prod = productLd({ product: { name: evil, sku: 'S' }, url: 'u', offers: [{ price: 1 }] });
  const html = render('product', { ld: prod });
  const { text, data } = blockOf(html);
  assert.ok(!text.includes('</script>')); // ok — the tag is not closed from inside a value
  assert.ok(!text.includes('\\u0026lt;')); // ok — no double escaping
  const name = (data['@graph'] || []).filter((x) => x['@type'] === 'Product')[0].name;
  assert.equal(name, evil); // ok — the literal `<` and `&` come back
  // عدد وسوم الإغلاق في الصفحة = عدد اللي اتفتح، يعني البلوك ماكسرهاش
  assert.equal((html.match(/<\/script>/g) || []).length, (html.match(/<script/g) || []).length);
});

test('29.4 · باقي الـhead زي ما هو: canonical وrobots وhreflang موجودين مع البلوك', () => {
  const html = render('home', { hreflang: { en: 'https://ibtekr.club/x/', 'x-default': 'https://ibtekr.club/x/' } });
  assert.ok(html.includes('<link rel="canonical" href="https://ibtekr.club/ar/x/">'));
  assert.ok(html.includes('name="robots" content="index, follow'));
  assert.ok(html.includes('hreflang="en"'));
  assert.ok(html.includes('<script type="application/ld+json">'));
});
