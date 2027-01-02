// ld.js — JSON-LD للصفحات (brief-SF-029 §3). نقي: بياخد البيانات وبيرجّع كائن، ومفيش شبكة ولا وقت.
// القاعدتين اللي بيحموا: **`<` بتتكتب `\u003c`** فاسم منتج فيه `</script>` مايقفلش الوسم،
// و**`aggregateRating` بس لو فيه تقييم حقيقي** — تقييم مخترع بيتعاقب عليه الموقع.

/** اسم الموقع اللي بيتكتب في كل كائن. */
export const BRAND = 'ابتكر';

/** رقم بلا كسور غريبة: 250.00 → 250 · 250.5 → 250.5. */
const num = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100) / 100;
};

/** تاريخ ISO للـ`priceValidUntil`: يوم كامل. */
const day = (v) => {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};

/**
 * عرض سعر لتركيبة: السعر والتوفر، و`priceValidUntil` لو الخصم ليه ميعاد.
 * @param o `{ price, currency, available, until }`.
 */
export function offerLd(o) {
  const price = num(o && o.price);
  if (price == null) return null;
  const out = {
    '@type': 'Offer',
    price,
    priceCurrency: String((o && o.currency) || 'EGP'),
    availability: (o && o.available === false) ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
  };
  const until = day(o && o.until);
  if (until) out.priceValidUntil = until;
  return out;
}

/**
 * منتج كامل: عرض لكل تركيبة، والشحن من مستند الشحن، وسياسة الإرجاع من `seo`، والتقييم لو حقيقي.
 * @param o `{ product, site, url, offers, shipping, returns, rating }`.
 */
export function productLd(o) {
  const p = (o && o.product) || {};
  const offers = (Array.isArray(o.offers) ? o.offers : []).map(offerLd).filter(Boolean);
  const out = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: String(p.name || ''),
    url: String((o && o.url) || ''),
    sku: String(p.sku || ''),
    brand: { '@type': 'Brand', name: String((o && o.brand) || BRAND) },
  };
  if (p.description) out.description = String(p.description);
  if (Array.isArray(p.images) && p.images.length) out.image = p.images.map(String);
  if (offers.length) out.offers = offers;
  const ship = (o && o.shipping) || null;
  if (ship && num(ship.rate) != null) {
    out.shippingDetails = {
      '@type': 'OfferShippingDetails',
      shippingRate: { '@type': 'MonetaryAmount', value: num(ship.rate), currency: String(ship.currency || 'EGP') },
      ...(ship.days != null
        ? {
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            transitTime: {
              '@type': 'QuantitativeValue',
              minValue: Number(ship.days) || 0,
              maxValue: Number(ship.days) || 0,
              unitCode: 'DAY',
            },
          },
        }
        : {}),
    };
  }
  const back = (o && o.returns) || null;
  if (back && back.days != null) {
    out.hasMerchantReturnPolicy = {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: String(back.country || 'EG'),
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: Number(back.days) || 0,
    };
  }
  const r = (o && o.rating) || null;
  // **بس لو فيه تقييم حقيقي**: عدد تقييمات > 0 وقيمة بين 1 و5
  if (r && Number(r.count) > 0 && num(r.value) != null && num(r.value) >= 1 && num(r.value) <= 5) {
    out.aggregateRating = { '@type': 'AggregateRating', ratingValue: num(r.value), reviewCount: Number(r.count) };
  }
  return out;
}

/** فتات الخبز: الترتيب من 1، وكل واحد باسمه ولينكه. */
export function breadcrumbLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: (Array.isArray(items) ? items : []).map((one, at) => ({
      '@type': 'ListItem',
      position: at + 1,
      name: String((one && one.name) || ''),
      item: String((one && one.url) || ''),
    })),
  };
}

/** مقال: العنوان والتواريخ والكاتب والصورة. */
export function articleLd(o) {
  const p = (o && o.page) || {};
  const out = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: String(p.title || ''),
    url: String((o && o.url) || ''),
    inLanguage: (o && o.lang) === 'ar' ? 'ar' : 'en',
  };
  if (p.published) out.datePublished = new Date(p.published).toISOString();
  if (p.modified) out.dateModified = new Date(p.modified).toISOString();
  if (p.image) out.image = String(p.image);
  if (o && o.author) out.author = { '@type': 'Person', name: String(o.author) };
  return out;
}

/** المنظمة: اسمها ولينكها وشعارها. */
export function organizationLd(o) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: String((o && o.name) || BRAND),
    url: String((o && o.url) || ''),
    ...((o && o.logo) ? { logo: String(o.logo) } : {}),
  };
}

/** الموقع وبحثه. */
export function websiteLd(o) {
  const url = String((o && o.url) || '');
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: String((o && o.name) || BRAND),
    url,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${url}${url.endsWith('/') ? '' : '/'}search/?q={q}`,
      'query-input': 'required name=q',
    },
  };
}

/**
 * النص اللي بيتحط جوه `<script type="application/ld+json">`: `JSON.stringify` و`<` بتبقى `\u003c`،
 * فمفيش قيمة تقدر تقفل الوسم — ولا `</script>` ولا `<!--`.
 * @param obj الكائن.
 * @returns النص الجاهز.
 */
export function jsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}
