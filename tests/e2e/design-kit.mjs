// The customer's page of «اعمل تصميمك» as its specs open it: served from design/ under its own policy, with the server's answers made up here
// from the seed's own rows and the server's own configOf — no network, no store and no database. Not a test file itself.
//
//   const { calls, errors, design, uploads } = await openProduct(page, 'coast', { lang, rules, doc, photos, many, review, asked, answer, slow, status, locked, pics });
//
// `calls` is every request the page sent (saves(calls) the saves), `design` what the server holds now, `errors` what the browser said is wrong.
// `review: 'team'` is the page as the team opens an order's design («عدّله إنت»), 'edit' as the customer it was sent back to opens it (`asked`:
// what he was asked for); `answer` is the server's answer to one action, in place of the usual one: { save: (b, design) => [409, { … }] }.
import { expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { configOf } from '../../supabase/functions/_shared/design-doc.js';

export const PAGE = 'https://design.ibtekr.club/', FN = 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/design', STORE = 'https://ibtekr.club';
export const root = new URL('../../design/', import.meta.url);
export const TYPE = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp' };
export const CSP = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('.htaccess', root), 'utf8'))[1];
export const PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
export const seed = (name) => JSON.parse(readFileSync(new URL('../../tools/design-seed/' + name, import.meta.url), 'utf8'));

// the seed as the database holds it, then the server's own answer to `config` for the customer's language
export const mug = seed('templates.page.json').filter((t) => (t.products || []).includes('mug'));
export const rows = {
  areas: [{ id: 'area-1', design_product_id: 'dp', side: 'front', name_ar: 'قدّام', name_en: 'Front', w_mm: 205, h_mm: 90, clip: 'rect', locked: false, extra_price: 0, position: 0 }],
  templates: mug.map((t) => ({ id: t.id, name_ar: t.ar, name_en: t.en, occasions: t.occ, bg: t.bg, artwork: t.art, artwork_over: t.over, elements: t.elements, w_mm: t.w, h_mm: t.h, size_w: t.size?.w, size_h: t.size?.h })),
  fonts: seed('fonts.json').map((f, i) => ({ slug: f.id, name_ar: f.ar, name_en: f.en, family: f.family, weight: f.weight, file_path: f.file, position: i, active: true, is_default: !!f.def })),
  occasions: seed('occasions.json').map((o, i) => ({ slug: o.id, name_ar: o.ar, name_en: o.en, starts_on: o.from, ends_on: o.to, position: i, active: true })),
};
// most tests here take the mug to the cart as it opens, its photo place still empty: they are about saving and the cart, so the empty place is
// only said. What stops the order (the settings' own default for it) has its tests below, with STOPS
export const TELL = { warn: { hole: 'tell' } };
export const CONFIG = (lang, rowsIn = rows, shape = null, prod = { name: 'المج السحري', price: 250 }, rules = TELL) => configOf({ rules, product: { id: 16, name: prod.name, image_url: STORE + '/wp-content/uploads/mug.webp', price: prod.price }, ...rowsIn, lang, shape: shape || { name_buttons: ['المج', 'mug'] }, // the mug's own name on the buttons, as its row has it (tools/design-seed)
  limits: { photos: 40, maxBytes: 20971520, chars: 60, textPx: 200 } });

/** Between two openings in one test: leave the page while its server is still ours, then take the routes off. Taken off with the page
 *  open, its last save looked for the real server (the CI of e3f91141). */
export const leave = async (page) => { await page.goto('about:blank'); await page.unrouteAll({ behavior: 'ignoreErrors' }); };
export async function open(page, opts = {}) {
  await page.context().route(new URL(FN).origin + '/**', (r) => r.abort()); // under the page's own routes: nothing here ever reaches the real one
  const calls = [], errors = [];
  const prod = opts.product || { name: 'المج السحري', price: 250 };
  let asset = 0; // opts.many: every photo has a name of its own
  const design = { id: '00000000-0000-4000-8000-00000000d001', token: 't' + 'x'.repeat(42), no: 1049, version: opts.doc ? 1 : 0, doc: opts.doc || null, locked: !!opts.locked, lang: 'ar' };
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (4|5)\d\d/.test(m.text())) errors.push(m.text()); });
  await page.route(PAGE + '**', (r) => { const p = new URL(r.request().url()).pathname, f = new URL('.' + (p === '/' ? '/index.html' : p), root); return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: TYPE[p.split('.').pop()] ?? 'text/html', headers: { 'content-security-policy': CSP, 'referrer-policy': 'no-referrer' } }) : r.fulfill({ status: 404, body: '' }); });
  // the upload itself: what the page sent is kept, so a test can look at the bytes of the design's own picture (P7)
  const uploads = [];
  await page.route(FN + '/upload/**', (r) => { uploads.push({ url: r.request().url(), body: r.request().postDataBuffer() }); return r.fulfill({ status: 200, body: '' }); });
  // a product's own picture (opts.pics): from the store, whose pictures no other page may read, or from our bucket, which lets this one
  await page.route((u) => u.pathname.includes('/pics/'), (r) => { const u = new URL(r.request().url()), body = opts.pics?.[u.pathname.split('/').pop()]; return body ? r.fulfill({ body, contentType: 'image/png', headers: { 'access-control-allow-origin': u.host.endsWith('supabase.co') ? '*' : STORE } }) : r.fulfill({ status: 404, body: '' }); });
  await page.route((u) => u.origin === STORE && !u.pathname.includes('/pics/'), (r) => (r.request().resourceType() === 'image' ? r.fulfill({ body: PX, contentType: 'image/png' }) : r.fulfill({ body: `<!doctype html><title>store</title><p id="from">${r.request().headers().referer ?? 'direct'}</p>`, contentType: 'text/html' })));
  await page.route(FN, async (r) => {
    const head = { 'access-control-allow-origin': 'https://design.ibtekr.club', 'access-control-allow-headers': 'content-type' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: head });
    const b = r.request().postDataJSON(); calls.push(b);
    const say = (status, body) => r.fulfill({ status, headers: head, json: body });
    const own = opts.answer?.[b.action]?.(b, design); if (own) return say(...own);
    if (opts.slow && b.action === 'save') await new Promise((ok) => setTimeout(ok, opts.slow));
    // the start carries the design and the page's configuration (REVIEW: the load speed), so a new design is one request
    if (b.action === 'start') return say(200, { id: design.id, no: design.no, token: design.token, group: opts.group || null,
      design: { no: design.no, status: typeof opts.status === 'function' ? opts.status() : opts.status || 'draft', locked: design.locked, lang: b.lang ?? 'ar', variation: null, group: opts.group || null,
        area: (opts.rows || rows).areas[0], areas: (opts.rows || rows).areas, version: design.version, doc: design.doc, photos: opts.photos || {},
        product: { name: prod.name, price: prod.price, image: STORE + '/wp-content/uploads/mug.webp', url: STORE + '/product/mug/' } },
      config: CONFIG(b.lang === 'en' ? 'en' : 'ar', opts.rows || rows, opts.shape || null, prod, opts.rules) });
    if (b.action === 'config') return say(200, { ...CONFIG(b.lang === 'en' ? 'en' : 'ar', opts.rows || rows, opts.shape || null, prod, opts.rules), turnstile: null });
    const loaded = () => ({ no: design.no, status: typeof opts.status === 'function' ? opts.status() : opts.status || 'draft', locked: design.locked, lang: b.lang ?? 'ar', variation: null, group: opts.group || null, area: (opts.rows || rows).areas[0], areas: (opts.rows || rows).areas, version: design.version, doc: design.doc, photos: opts.photos || {}, product: { name: prod.name, price: prod.price, image: STORE + '/wp-content/uploads/mug.webp', url: STORE + '/product/mug/' } });
    if (b.action === 'load') return say(200, loaded());
    // an order's design, opened from a link: by the customer it was sent back to (review: 'edit') or by the team, «عدّله إنت» (review: 'team')
    if (b.action === 'open_link') return say(200, { ...loaded(), id: design.id, token: design.token, review: opts.review || null, asked: opts.asked || null });
    if (b.action === 'photo_start') return say(200, { url: FN + '/upload/' + design.id + '/p.png', path: design.id + '/p.png', headers: {} });
    if (b.action === 'photo_done') return say(200, { id: 'asset-' + (opts.many ? (asset += 1) : 1), w: 900, h: 700, url: STORE + '/wp-content/uploads/mine.png' });
    if (b.action === 'save') { if (b.version !== design.version) return say(409, { error: 'version', version: design.version }); design.doc = b.doc; design.version += 1; return say(200, { version: design.version }); }
    if (b.action === 'confirm') { design.confirmed = b.version; return say(200, { confirmed: b.version }); }
    if (b.action === 'photo_remove' || b.action === 'photo_restore') return say(200, {});
    if (b.action === 'preview_start') return say(200, { url: FN + '/upload/' + design.id + '/preview.png', path: design.id + '/preview.png' });
    if (b.action === 'preview_done') return say(200, { path: b.path, w: 600, h: 263 });
    if (b.action === 'ai_preview') return say(200, { image: 'data:image/png;base64,' + PX.toString('base64'), left: 2 });
    if (b.action === 'to_cart') return say(200, { url: STORE + '/product/mug/?ibtekr-design=' + 'k'.repeat(43) });
    return say(400, { error: 'unknown_action' });
  });
  return { calls, errors, design, uploads };
}

export const saves = (calls) => calls.filter((c) => c.action === 'save');
/** A product's own rows and shape out of the seed, as the database holds them (the accept spec's own `prod`), and the page opened
 *  on it — so a test of a point about a product uses that product, not a configuration made up for the test. */
export const prodOf = (key) => {
  const p = seed('products.page.json').find((x) => x.key === key);
  const mine = seed('templates.page.json').filter((t) => (t.products || []).includes(key));
  return {
    p,
    rows: { ...rows,
      areas: p.areas.map((a, i) => ({ id: key + '-' + a.side, design_product_id: 'dp', side: a.side, name_ar: a.ar, name_en: a.en, w_mm: a.w, h_mm: a.h, clip: a.clip, locked: false, extra_price: a.price || 0, position: i, opt: a.opt ?? null, opt_value: a.optValue ?? null, first_template: a.first ?? null, page_key: a.page ?? null, question: a.question ?? null })),
      templates: mine.map((t) => ({ id: t.id, name_ar: t.ar, name_en: t.en, occasions: t.occ, bg: t.bg, artwork: t.art, artwork_over: t.over, elements: t.elements, w_mm: t.w, h_mm: t.h, size_w: t.size?.w, size_h: t.size?.h, page: !!t.page })) },
    shape: { shape: p.shape, print: p.print, ink: p.ink, tools: p.tools, copy: p.copy, multi: p.multi, gate: p.gate, pages: p.pages, fields: p.fields, layout: p.layout, opts: p.opts, mug: p.mug, draw: p.draw, letters: p.letters, name_buttons: p.it, threads: p.threads, card: p.card, scene: p.scene, frame: p.frame, note: p.note },
  };
};
export const openProduct = async (page, key, opts = {}) => {
  const x = prodOf(key);
  const r = await open(page, { rows: x.rows, shape: x.shape, product: { name: x.p.ar, price: opts.price || 250 }, ...opts });
  await page.goto(PAGE + '?product=16&lang=' + (opts.lang || 'ar') + (opts.review ? '&edit=' + 'e'.repeat(43) : ''));
  // a product designed by questions has no tabs, and an album that is waiting for its photos shows its gate before the board
  await expect(page.locator('.panel:visible, .quiz:visible, .gate:visible').first()).toBeVisible({ timeout: 15000 });
  return { ...r, p: x.p };
};
// P3-fix1: the document is v3 (one document, every variant, its choices and its page order). These read any shape the page saves.
export const sheetsOf = (doc) => (doc && doc.v === 3 ? (doc.variants.find((v) => v.id === doc.active) || doc.variants[0])?.areas ?? [] : (doc?.areas ?? (doc && doc.objs ? [doc] : [])));
// the editor saves on a debounce; a fixed wait flakes on a loaded machine, so wait until the saved document has pages in it
export const waitSheets = async (read) => { await expect.poll(() => { const v = read(); return v == null ? '[]' : (typeof v === 'string' ? v : JSON.stringify(v)); }, { timeout: 15000 }).not.toBe('[]'); };
/** A thing taken by the hand from one place to another, in steps the page sees. */
export const carry = async (page, from, to) => {
  const a = await from.boundingBox(), b = await to.boundingBox(), [x, y, X, Y] = [a.x + a.width / 2, a.y + a.height / 2, b.x + b.width / 2, b.y + b.height / 2];
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 12; i += 1) await page.mouse.move(x + (X - x) * i / 12, y + (Y - y) * i / 12);
  await page.mouse.up();
};
export const orderOf = (doc) => (doc && doc.v === 3 ? (doc.variants.find((v) => v.id === doc.active) || doc.variants[0])?.order ?? [] : (doc?.areas ?? []).map((x) => x.id));
// the objects of the sheet on the screen, whatever shape the document was saved in
export const objsOf = (doc) => (doc && doc.v === 3 ? sheetsOf(doc)[0]?.objs ?? [] : (doc?.objs ?? []));
export const sizeOf = (doc) => (doc && doc.v === 3 ? { w: sheetsOf(doc)[0]?.w ?? 0, h: sheetsOf(doc)[0]?.h ?? 0 } : { w: doc?.w ?? 0, h: doc?.h ?? 0 });
export const optsOf = (doc) => (doc && doc.v === 3 ? (doc.variants.find((v) => v.id === doc.active) || doc.variants[0])?.opts ?? {} : (doc?.opts ?? {}));
