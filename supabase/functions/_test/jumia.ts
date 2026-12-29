// deno-lint-ignore-file no-explicit-any
// Jumia's Vendor Center as it answers (never deployed: nothing outside this folder and the tests imports it). Read from Jumia's own GPM
// API document (v1.3, 29 Dec 2026): POST /token, GET /shops, and GET /catalog/products paginated by «next token» — the page's answer
// carries `nextToken`, and the next call sends it as `token`. `size` is 1..100. Every call is recorded with its method, so a test can
// prove the pull never writes to the shop.
import type { Reply, WooCall } from './fakes.ts';

export type JumiaCall = { method: string; path: string; query: Record<string, string>; headers: Record<string, string>; body: any };

type Product = Record<string, any>;

/** One product as Jumia's catalogue writes it: the seller SKU sits on the variation, the price on its business client. */
export function product(o: { id: string; name: string; parentSku?: string; shopId?: string; image?: string; variations?: { id: string; sku: string; ean?: string; price?: number }[] }): Product {
  return {
    id: o.id, name: o.name, description: 'x', parentSku: o.parentSku ?? '', shop: { id: o.shopId ?? 'shop-eg' },
    brand: { code: 1, name: 'Ibtekr' }, category: { code: 2, name: 'Home' },
    images: o.image ? [{ url: o.image, originalUrl: o.image, primary: true }] : [],
    attributeSetId: 'as-1', attributes: [], createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z',
    variations: (o.variations ?? []).map((v) => ({
      id: v.id, sellerSku: v.sku, barcodeEan: v.ean ?? null, variation: 'x',
      globalPrice: { value: v.price ?? 100, updatedAt: '2026-12-20T00:00:00Z' },
      attributes: [], businessClients: { code: 'jumia-eg', name: 'Jumia', countryName: 'Egypt', countryCode: 'EG',
        sku: v.sku, visible: true, status: 'ACTIVE', qc: { status: 'APPROVED' }, price: { value: v.price ?? 100 } },
    })),
  };
}

export type JumiaOpts = {
  products?: Product[];                       // the whole catalogue, in the shop's own order
  shops?: Record<string, any>[];              // GET /shops' answer
  size?: number;                              // the page size the fake honours when the caller sends none (Jumia's default is 10)
  fail?: Record<number, Reply>;               // the Nth call (1-based) answers this instead — a 429, a 500
  onCall?: (call: JumiaCall, n: number) => Reply | undefined | void;
};

/** A fetch that answers as Jumia does, and records every call with its method. */
export function fakeJumia(opts: JumiaOpts = {}) {
  const calls: JumiaCall[] = [];
  const catalogue = opts.products ?? [];
  const shops = opts.shops ?? [{ id: 'shop-eg', name: 'Ibtekr EG', email: 'eg@ibtekr.test',
    businessClients: [{ name: 'Jumia', code: 'jumia-eg', countryCode: 'EG', countryName: 'Egypt', status: 'ACTIVE', shortCode: 'EG100' }] }];
  const fetch = (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const call: JumiaCall = { method: init.method ?? 'GET', path: url.pathname, query: Object.fromEntries(url.searchParams),
      headers: Object.fromEntries(new Headers(init.headers).entries()), body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const n = calls.length;
    const stop = opts.onCall?.(call, n) ?? opts.fail?.[n];
    if (stop) return Promise.resolve(reply(stop));
    if (call.method === 'POST' && call.path === '/token') return Promise.resolve(reply({ body: { access_token: 'tok-1', expires_in: 3600 } }));
    if (call.method !== 'GET') return Promise.resolve(reply({ status: 405, body: { message: 'method not allowed' } }));
    if (call.path === '/shops') return Promise.resolve(reply({ body: { shops } }));
    if (call.path === '/catalog/products') {
      const size = Math.min(Math.max(Number(call.query.size) || opts.size || 10, 1), 100);
      const from = Number(call.query.token ?? 0);
      const page = catalogue.slice(from, from + size);
      const next = from + size < catalogue.length ? String(from + size) : undefined;
      return Promise.resolve(reply({ body: next ? { products: page, nextToken: next } : { products: page } }));
    }
    return Promise.resolve(reply({ status: 404, body: { message: 'no route' } }));
  };
  return { fetch: fetch as typeof globalThis.fetch, calls, writes: () => calls.filter((c) => c.method !== 'GET' && !(c.method === 'POST' && c.path === '/token')) };
}

function reply(r: Reply): Response {
  return new Response((r.text ?? JSON.stringify(r.body ?? null)) as BodyInit, { status: r.status ?? 200, headers: { 'content-type': 'application/json', ...(r.headers ?? {}) } });
}

export type { Reply, WooCall };
