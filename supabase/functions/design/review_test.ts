// deno-lint-ignore-file no-explicit-any
// The review's side of the function `design` (docs/superpowers/plans/2026-12-23-design-editor.md, P7/P8): a member's calls from the
// system (who, from where, on which design), the message and its one link, the customer's side of that link, and the maker's files on
// the store. The fake database of ../_test/fakes.ts; no network — Resend is a function here.
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { tellDue } from '../_shared/design-tell.ts';
import { handler } from './index.ts';
import { storeSign } from '../_shared/design.js';
import { ENV, NOW, fakeDb } from '../_test/fakes.ts';

const APP = 'https://operation-system.ibtekr.club', PAGE = 'https://design.ibtekr.club';
const D = '00000000-0000-4000-8000-00000000d001', DP = '00000000-0000-4000-8000-0000000dd001', AREA = '00000000-0000-4000-8000-0000000aa001', FROM = '00000000-0000-4000-8000-00000000d000';
const PIC = '00000000-0000-4000-8000-00000000a001';
const DOC = { v: 1, w: 200, h: 90, bg: '#FFFFFF', objs: [{ id: 'p', k: 'photo', p: PIC, x: 50, y: 45, w: 60, h: 60 }] };

function setup(design: any = {}, order: any = {}, cfg: any = {}) {
  const mails: any[] = [];
  const db: any = fakeDb({
    products: [{ id: 9001, name: 'Magic mug', price: 250, permalink: 'https://x.test/product/mug/', translation_ids: { en: 9001, ar: 9002 } }, { id: 9002, name: 'المج السحري', price: 250 }],
    design_products: [{ id: DP, product_id: 9001, shape: 'full', active: true }],
    design_areas: [{ id: AREA, design_product_id: DP, name_ar: 'الوش', w_mm: 200, h_mm: 90, position: 0 }],
    designs: [
      { id: D, no: 1052, design_product_id: DP, lang: 'ar', status: 'needs_changes', wait: 'agree', order_id: 77, order_item_id: 5, doc: DOC, doc_version: 3, asked: 'صغّرنا الكلام', token_hash: 'x', locked_at: NOW, copied_from: FROM, opened_at: null, ...design },
      { id: FROM, no: 1000, design_product_id: DP, lang: 'ar', status: 'printed', order_id: 60, doc: DOC, doc_version: 1, token_hash: 'y' },
    ],
    design_assets: [{ id: PIC, design_id: FROM, storage_path: FROM + '/a.png', kind: 'original', mime: 'image/png', w: 900, h: 900, removed_at: null }],
    orders: [{ id: 77, number: '181668', customer_name: 'سلوى زيتوني', customer_phone: '01200007052', confirm: 'مؤكد بعربون', payment_method: 'cod', raw: { billing: { email: 'salwa@example.com' } }, ...order }],
    design_events: [], design_links: [], settings: [],
  }, {
    rpc: {
      design_page_rules: () => ({}),
      design_cfg: () => ({ chan: { wa: true, mail: true }, link_days: 7, after: 'deposit', ...cfg }),
      design_rate_take: () => true,
      design_link_new: async ({ p_id, p_hash, p_kind, p_days, p_by }: any) => { await db.from('design_links').insert({ hash: p_hash, design_id: p_id, kind: p_kind, expires_at: '2099-01-01T00:00:00Z', used_at: null, created_by: p_by }); return { ok: true, days: p_days }; },
      design_link_take: ({ p_hash, p_kind }: any) => db.rows('design_links').find((l: any) => l.hash === p_hash && l.kind === p_kind)?.design_id ?? null,
    },
    storage: { ['designs/' + FROM + '/a.png']: new Uint8Array([1]), ['design-print/' + D + '/a.pdf']: new Uint8Array([1]), ['design-print/' + D + '/b.pdf']: new Uint8Array([1]) },
  });
  const deps: any = { env: { ...ENV, WOO_URL: 'https://shop.test', DESIGN_TRIAL: '1', RESEND_API_KEY: 're_x' }, db, now: () => NOW,
    fetchImpl: (url: string, init: any) => { mails.push({ url, ...JSON.parse(init.body) }); return Promise.resolve(new Response('{}', { status: 200 })); },
    userId: (jwt: string) => Promise.resolve(['cs', 'viewer'].includes(jwt) ? jwt : null),
    userDb: (jwt: string) => ({ rpc: () => Promise.resolve({ data: jwt === 'cs' }) }) };
  const send = async (body: any, headers: any) => { const res = await handler(new Request('https://fn.test/design', { method: 'POST', headers, body: JSON.stringify(body) }), deps); return { status: res.status, body: await res.json() }; };
  return { db, deps, mails, member: (b: any, jwt = 'cs', origin = APP) => send({ id: D, ...b }, { origin, authorization: 'Bearer ' + jwt }), page: (b: any) => send(b, { origin: PAGE }), send };
}
const tokenIn = (text: string, k: string) => new URL(/https:\S+/.exec(text)![0]).searchParams.get(k);

Deno.test('review: a member who reviews, from the system itself — nobody else', async () => {
  const s = setup();
  assertEquals((await s.member({ action: 'team_send', via: ['mail'] }, 'viewer')).status, 403);
  assertEquals((await s.member({ action: 'team_send', via: ['mail'] }, 'nobody')).status, 401);
  assertEquals((await s.member({ action: 'team_send', via: ['mail'] }, 'cs', PAGE)).status, 403, 'the customer’s page is not the system');
  assertEquals((await s.send({ action: 'load', id: D, token: 'a'.repeat(43) }, { origin: APP, authorization: 'Bearer cs' })).status, 403, 'and the system does not speak as a customer');
  assertEquals(s.mails.length, 0);
});

Deno.test('review: «ابعته للموافقة» — one link in the message, what we changed, and nothing else of the order', async () => {
  const s = setup();
  assertEquals((await s.member({ action: 'team_ways' })).body, { mail: true });
  const r = await s.member({ action: 'team_send', via: ['wa', 'mail'] });
  assertEquals([r.status, r.body.sent.mail, r.body.sent.wa], [200, 'sent', 'not_linked'], 'the way that is not linked says so, and the other still goes');
  const m = s.mails[0];
  assertEquals(m.to, ['salwa@example.com']);
  assertMatch(m.text, /^أهلًا يا سلوى، عدّلنا تصميمك «المج السحري» \(D-1052\)/);
  assert(m.text.includes('صغّرنا الكلام') && !/181668|0120|250|زيتوني/.test(m.text), m.text);
  assertEquals([s.db.row('designs', D).sent, s.db.row('designs', D).opened_at], [['mail'], null]);
  // the customer opens it: the faces, the pictures of the first design (this one is «اطلب تاني»), and «اللينك اتفتح» once
  const token = tokenIn(m.text, 'approve');
  const a = await s.page({ action: 'approve_take', token });
  assertEquals([a.status, a.body.asked, a.body.areas[0].w, typeof a.body.photos[PIC]], [200, 'صغّرنا الكلام', 200, 'string']);
  await s.page({ action: 'approve_take', token });
  assertEquals(s.db.rows('design_events').map((e: any) => e.what), ['sent', 'opened']);
});

Deno.test('review: the customer’s edit — his own page opens on the order’s design, and says it is a review’s', async () => {
  const s = setup({ wait: 'edit', locked_at: null, asked: 'الصورة ضعيفة' });
  const r = await s.member({ action: 'team_send', via: ['mail'], mail: 'other@example.com' });
  assertEquals([r.status, s.mails[0].to], [200, ['other@example.com']], 'the address the member typed wins');
  const o = await s.page({ action: 'open_link', token: tokenIn(s.mails[0].text, 'edit') });
  assertEquals([o.status, o.body.review, o.body.asked, typeof o.body.photos[PIC]], [200, 'edit', 'الصورة ضعيفة', 'string']);
});

Deno.test('review: «عدّله إنت» opens only while it is ours to edit; a closed way is not used; a design in review sends nothing', async () => {
  const t = setup({ wait: 'team', locked_at: null });
  const r = await t.member({ action: 'team_open' });
  assertEquals(r.status, 200); assertMatch(r.body.url, /^https:\/\/design\.ibtekr\.club\/\?edit=[\w-]{43}&product=9002&lang=ar&team=1$/);
  assertEquals((await t.member({ action: 'team_send', via: ['mail'] })).status, 409, 'half an edit is not sent');
  assertEquals((await setup().member({ action: 'team_open' })).status, 409);
  assertEquals((await setup({}, {}, { chan: { wa: true, mail: false } }).member({ action: 'team_send', via: ['mail'] })).body, { error: 'via' });
  assertEquals((await setup({ status: 'pending_review', wait: null }).member({ action: 'team_send', via: ['mail'] })).status, 409);
});

Deno.test('the maker’s files on the store: approved and the money in — the deposit, or the whole order paid online', async () => {
  const files = { status: 'approved', wait: null, print_path: D + '/a.pdf', print_files: [{ area: 'x', path: D + '/a.pdf' }, { area: 'y', path: D + '/b.pdf' }, { area: 'z', path: D + '/a.pdf' }] };
  const ask = async (design: any, order: any = {}) => {
    const s = setup({ ...files, ...design }, order); const body = { action: 'vendor_files', designs: [D], site: 'https://shop.test' };
    const time = String(Math.floor(Date.parse(NOW) / 1000));
    return (await s.send(body, { 'x-ibtekr-time': time, 'x-ibtekr-sign': await storeSign(ENV.WOO_WEBHOOK_SECRET, time, JSON.stringify(body)) })).body.designs[0];
  };
  const ok = await ask({});
  assertEquals([ok.ready, ok.files.map((f: any) => f.name)], [true, ['a.pdf', 'b.pdf']]);
  assert(!JSON.stringify(ok).includes('سلوى'));
  assertEquals((await ask({ status: 'pending_review' })).files, []);
  assertEquals((await ask({}, { confirm: 'مؤكد بدون عربون' })).files, []);
  assertEquals((await ask({}, { confirm: 'غير مؤكد', payment_method: 'paymob', raw: { date_paid_gmt: '2026-12-20T10:00:00' } })).ready, true);
  assertEquals((await ask({}, { confirm: 'غير مؤكد', payment_method: 'cod', raw: { date_paid_gmt: '2026-12-20T10:00:00' } })).ready, false, 'cash on delivery is not paid until it is delivered');
});

Deno.test('the picture of a cart line: a version of this design only — another design’s line is not found by its key', async () => {
  const s = setup(), tok = 'z'.repeat(43), hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tok))), (b) => b.toString(16).padStart(2, '0')).join('');
  const G1 = '00000000-0000-4000-8000-00000000e001', L1 = '00000000-0000-4000-8000-00000000e002', L2 = '00000000-0000-4000-8000-00000000e003';
  for (const x of [{ id: G1, no: 1, status: 'draft', token_hash: hash, variant_group: G1 }, { id: L1, no: 2, status: 'in_cart', variant_group: G1, variant_key: 'v2', token_hash: 'a' }, { id: L2, no: 3, status: 'in_cart', variant_group: FROM, variant_key: 'v9', token_hash: 'b' }]) await s.db.from('designs').insert({ design_product_id: DP, lang: 'ar', doc: DOC, doc_version: 1, order_id: null, locked_at: null, ...x });
  assertEquals((await s.page({ action: 'preview_start', id: G1, token: tok, key: 'v9' })).status, 404);
  const r = await s.page({ action: 'preview_start', id: G1, token: tok, key: 'v2' });
  assertEquals(r.status, 200); assert(JSON.stringify(r.body).includes(L1), 'the version’s own folder');
});

Deno.test('fonts: one family from Google, whole and ours — from the library’s own members, and from no other address', async () => {
  const s = setup(), got: string[] = [];
  let css = "@font-face{font-family:'Tajawal';font-weight:400;src:url(https://fonts.gstatic.com/s/t.ttf) format('truetype');}", file = new Uint8Array([0, 1, 0, 0, 9]);
  s.deps.fetchImpl = (url: string) => { got.push(url); return Promise.resolve(new Response(url.includes('googleapis') ? css : file)); };
  const add = (family: unknown, jwt = 'cs') => s.member({ action: 'font_google', family }, jwt);
  assertEquals((await add('Tajawal', 'viewer')).status, 403);
  assertEquals((await add('x&text=y')).status, 400);
  assertEquals(got.length, 0);
  const r = await add('Reem  Kufi');
  assertEquals([r.status, r.body.family, /^design-lib\/fonts\/reem-kufi-[0-9a-f]{8}\.ttf$/.test(r.body.path)], [200, 'Reem Kufi', true]);
  assertEquals(got[0], 'https://fonts.googleapis.com/css?family=Reem+Kufi:700', 'its bold file: what the popup showed');
  const plain = s.deps.fetchImpl; got.length = 0; // a family with no bold one: its plain file
  s.deps.fetchImpl = (url: string) => (url.endsWith(':700') ? (got.push(url), Promise.resolve(new Response('', { status: 400 }))) : plain(url));
  assertEquals([(await add('Lateef')).status, got[1]], [200, 'https://fonts.googleapis.com/css?family=Lateef']); s.deps.fetchImpl = plain;
  file = new TextEncoder().encode('<html>'); assertEquals((await add('Tajawal')).status, 502, 'not a font');
  css = 'src: url(https://evil.test/a.ttf)'; assertEquals((await add('Tajawal')).status, 404);
});

Deno.test('the clock: a reminder with a fresh link to the way he was asked on, «اتطبع» without one — each once', async () => {
  const s = setup({ wait: 'edit', sent: ['mail'], told: [] });
  s.db.patch('designs', FROM, { order_id: 77, told: [] });
  let due: any[] = [{ id: D, kind: 'nudge' }, { id: FROM, kind: 'printed' }, { id: FROM, kind: 'drop' }];
  const db: any = new Proxy(s.db, { get: (t: any, k: string) => (k === 'rpc' ? (n: string, a: any) => (n === 'design_tell_due' ? Promise.resolve({ data: due }) : t.rpc(n, a)) : t[k]) });
  const run = () => tellDue({ env: s.deps.env, db, now: () => NOW, fetch: s.deps.fetchImpl });
  assertEquals(await run(), { due: 2, sent: 2 });
  assertEquals(s.mails.map((m: any) => [m.to[0], /بنفكّرك/.test(m.text), /https:/.test(m.text), /اتطبع/.test(m.subject)]), [['salwa@example.com', true, true, false], ['salwa@example.com', false, false, true]]);
  assertEquals([s.db.row('designs', D).told, s.db.row('designs', FROM).told], [['nudge'], ['printed']]);
  assertEquals((await run())!.sent, 0, 'once'); assertEquals(s.mails.length, 2);
  due = []; assertEquals(await run(), { due: 0, sent: 0 });
});
