export const BRAND = 'ابتكر';

const num = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100) / 100;
};

const day = (v) => {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};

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

  if (r && Number(r.count) > 0 && num(r.value) != null && num(r.value) >= 1 && num(r.value) <= 5) {
    out.aggregateRating = { '@type': 'AggregateRating', ratingValue: num(r.value), reviewCount: Number(r.count) };
  }
  return out;
}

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

export function organizationLd(o) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: String((o && o.name) || BRAND),
    url: String((o && o.url) || ''),
    ...((o && o.logo) ? { logo: String(o.logo) } : {}),
  };
}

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

export function jsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}
