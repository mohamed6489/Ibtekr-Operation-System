import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { draw } from '../../storefront/pages/product.js';

// SF-039 · bidi is invisible to a text assertion: «-28%» and «.A lamp» are the same characters either way. So this
// measures the thing the shopper sees — the alignment of the lines that hold a Latin run on an Arabic page, and the
// box each one occupies — in a real browser.
const manifest = JSON.parse(
  readFileSync(new URL('../../storefront/public/_sf/manifest.json', import.meta.url), 'utf8'),
);
const CSS = ['tokens.css', 'base.css', 'product.css']
  .map((name) =>
    `<link rel="stylesheet" href="file://${
      new URL('../../storefront/public/_sf/' + manifest[name], import.meta.url).pathname
    }">`
  )
  .join('');

const productOf = (lang) => ({
  id: 900,
  lang,
  path: '/product/a-lamp/',
  other: '/ar/product/lamp/',
  layout: 'side',
  name: lang === 'ar' ? 'لمبة مصنوعة بإيد' : 'A lamp made by hand',
  sku: 'LAMP',
  choose: true,
  custom: false,
  one: false,
  stock: 'in',
  price: 2650,
  to: null,
  was: 3690,
  off: 28,
  images: [{ src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', set: '1050x1200 190x217', alt: null }],
  short: '<p>A lamp made by hand.</p>',
  html: '<p>The long words.</p>',
  options: [{
    key: 'pa_color',
    label: lang === 'ar' ? 'اللون' : 'Colour',
    choose: true,
    show: false,
    values: [
      { slug: 'beige', label: lang === 'ar' ? 'بيج' : 'Beige', to: '/colour/beige/' },
    ],
  }],
  variations: [{ id: 501, price: 2650, was: 3690, stock: 'in', sku: 'LAMP-SM', options: { pa_color: 'beige' } }],
  first: { variation_id: 501 },
  brand: { name: 'Lamsa', to: '/brand/lamsa/', image: null, set: null },
  store: { name: 'Ibtekr store', to: '/store/ibtekr/' },
  days: 5,
  up: [{ label: 'Decor', to: '/product-category/decor/' }],
  prev: null,
  next: null,
  reviews: { count: 3, average: 4.7, items: [] },
  fields: [],
  note: null,
  related: [],
  title: 'A lamp',
  description: 'A lamp made by hand.',
  index: true,
});

test('SF-039 · on the Arabic page the lines with a Latin run keep the column’s right edge', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' + CSS +
    '</head><body><div class="sf-wrap">' + draw({ product: productOf('ar'), lang: 'ar' }) + '</div></body></html>';
  await page.setContent(html, { waitUntil: 'load' });
  // the box of a block is the column's width whatever its direction — it is the *text* that moves, so the range is
  // what gets measured here, not the element
  const box = await page.evaluate(() => {
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return {
        right: Math.round(r.right),
        left: Math.round(r.left),
        align: getComputedStyle(el).textAlign,
        dir: getComputedStyle(el).direction,
      };
    };
    return { price: pick('.sf-pprice'), seller: pick('.sf-seller'), short: pick('.sf-short'), name: pick('.sf-pname') };
  });
  for (const key of ['price', 'seller', 'short', 'name']) {
    expect(box[key], key + ' is on the page').not.toBeNull();
    // every one of them lines up on the column's right edge, not its left
    expect(Math.abs(box[key].right - box.price.right), key + ': shares the right edge with the price')
      .toBeLessThanOrEqual(2);
    expect(box[key].align, key + ': the alignment is the page’s, not the run’s').toMatch(/^(right|start)$/);
  }
  // and the runs themselves are isolated, so the sign and the full stop stay where they were written
  const said = await page.evaluate(() => ({
    badge: document.querySelector('.sf-pbadge-off')?.textContent,
    short: document.querySelector('.sf-short')?.textContent,
    seller: document.querySelector('.sf-seller')?.textContent,
  }));
  expect(said.badge).toBe('-28%');
  expect(said.short).toBe('A lamp made by hand.');
  expect(said.seller).toBe('Ibtekr store · Lamsa');
});
