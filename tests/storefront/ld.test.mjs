// 29.3 — JSON-LD لكل نوع صفحة (brief-SF-029 §3): الخانات الإجبارية موجودة، والتقييم بس لو حقيقي،
// واسم منتج فيه `</script>` مايقفلش الوسم.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  articleLd,
  breadcrumbLd,
  jsonLd,
  offerLd,
  organizationLd,
  productLd,
  websiteLd,
} from '../../storefront/lib/ld.js';

const product = { name: 'شاحن', sku: 'SKU-1', description: 'وصف', images: ['/a.jpg', '/b.jpg'] };

test('29.3 · المنتج: عرض لكل تركيبة، والسعر والتوفر، و`priceValidUntil` لو الخصم ليه ميعاد', () => {
  const one = productLd({
    product,
    url: 'https://ibtekr.club/product/charger/',
    brand: 'ابتكر',
    offers: [
      { price: 250, currency: 'EGP', available: true },
      { price: 300, currency: 'EGP', available: false, until: '2027-02-01T00:00:00Z' },
    ],
  });
  assert.equal(one['@type'], 'Product');
  assert.equal(one.name, 'شاحن');
  assert.equal(one.sku, 'SKU-1');
  assert.deepEqual(one.image, ['/a.jpg', '/b.jpg']);
  assert.equal(one.offers.length, 2); // ok — an offer per variant, not one for the product
  assert.equal(one.offers[0].price, 250);
  assert.equal(one.offers[0].priceCurrency, 'EGP');
  assert.equal(one.offers[0].availability, 'https://schema.org/InStock');
  assert.equal(one.offers[1].availability, 'https://schema.org/OutOfStock');
  assert.equal(one.offers[1].priceValidUntil, '2027-02-01'); // ok — the discount has an end
});

test('29.3 · الشحن وسياسة الإرجاع من مستنداتها', () => {
  const one = productLd({
    product,
    url: 'x',
    offers: [{ price: 10 }],
    shipping: { rate: 60, currency: 'EGP', days: 5 },
    returns: { days: 14, country: 'EG' },
  });
  assert.equal(one.shippingDetails.shippingRate.value, 60);
  assert.equal(one.shippingDetails.deliveryTime.transitTime.maxValue, 5);
  assert.equal(one.hasMerchantReturnPolicy.merchantReturnDays, 14);
});

test('29.3 · aggregateRating بس لو فيه تقييم حقيقي', () => {
  assert.equal(productLd({ product, offers: [{ price: 10 }] }).aggregateRating, undefined); // ok — no rating, no claim
  assert.equal(
    productLd({ product, offers: [{ price: 10 }], rating: { count: 0, value: 4.5 } }).aggregateRating,
    undefined,
  ); // ok — zero reviews
  assert.equal(
    productLd({ product, offers: [{ price: 10 }], rating: { count: 3, value: 0 } }).aggregateRating,
    undefined,
  ); // ok — impossible value
  const real = productLd({ product, offers: [{ price: 10 }], rating: { count: 3, value: 4.5 } });
  assert.deepEqual(real.aggregateRating, { '@type': 'AggregateRating', ratingValue: 4.5, reviewCount: 3 });
});

test('29.3 · اسم منتج فيه `</script>` مايقفلش الوسم', () => {
  const evil = { name: '</script><b>x</b>', sku: 'S' };
  const text = jsonLd(productLd({ product: evil, offers: [{ price: 1 }] }));
  assert.ok(!text.includes('</script>')); // ok — the tag cannot be closed from inside a value
  assert.ok(text.includes('\\u003c/script')); // ok — it is escaped, not dropped
  assert.ok(!text.includes('<!--'));
});

test('29.3 · الفتات والأرقام بالترتيب، والمقال بتاريخيه، والمنظمة والموقع', () => {
  const crumbs = breadcrumbLd([{ name: 'الرئيسية', url: '/' }, { name: 'المتجر', url: '/shop/' }]);
  assert.deepEqual(crumbs.itemListElement.map((x) => x.position), [1, 2]);
  const art = articleLd({
    page: { title: 'مقال', published: '2027-01-01T09:00:00Z', modified: '2027-01-02T09:00:00Z' },
    url: '/post/x/',
    lang: 'ar',
    author: 'سارة',
  });
  assert.equal(art.datePublished, '2027-01-01T09:00:00.000Z');
  assert.equal(art.inLanguage, 'ar');
  assert.equal(art.author.name, 'سارة');
  assert.equal(organizationLd({ url: 'https://ibtekr.club' })['@type'], 'Organization');
  assert.equal(websiteLd({ url: 'https://ibtekr.club/' }).potentialAction.target, 'https://ibtekr.club/search/?q={q}');
});
