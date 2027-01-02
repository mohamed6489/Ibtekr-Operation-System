// deno-lint-ignore-file no-explicit-any
// «حالة الشحن» in the auto-reply (Safwat 13 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md decision 21): the customer asks
// about his order's shipment → its stage, company, tracking number and link from order_tracking (his own order only); no shipment yet →
// the team (no_data). The team's «الأوردرات الرئيسية › حالة الشحن» by stage is in ar_team_test-like readers (TEAM_ASKS 'orders.ship').
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { arInbound } from '../_shared/ar-run.ts';
import { orderVars, SHIP_WORD } from '../_shared/ar-answer.js';
import { teamSpec, teamModeIn } from '../_shared/ar-team.js';
import { fakeDb, unsign } from '../_test/fakes.ts';

const CUST = '00000000-0000-4000-8000-0000000007c1'; const CONV = '00000000-0000-4000-8000-0000000007d1'; const SHIP = '00000000-0000-4000-8000-0000000007e1';
const NOW = '2026-12-13T10:00:00.000Z';
const ORDER = { id: 184001, number: '184001', status: 'قيد الشحن', status_custom: null, confirm: 'مؤكد بعربون', confirm_at: '2026-12-05', deposit: 500, total: 3200, placed_at: '2026-12-04T10:00:00.000Z', archived: false };
function setup(tracking: any[]) {
  const graph: any[] = [];
  const db = fakeDb({
    settings: [{ section: 'ar', data: { live: true, from: '09:00', to: '22:00', outside: 'note', outsideText: 'برّه', silenceH: 2, maxChain: 3, handoff: ['كلم حد'], dict: [],
      unk: { text: 'الفريق هيتواصل معاك', textEn: 'x', to: { customers: ['cs', 'all'], makers: ['vendors_followup', 'all'], team: ['admin', 'manager'] } } } }, { section: 'cs', data: { auto: { daily: { wa1: 250 } } } }],
    cs_channels: [{ id: 'wa1', name: 'واتساب 1', audience: 'customers', kind: 'meta', status: 'connected' }],
    cs_customers: [{ id: CUST, phone: '01012345678', name: 'نهى', consent: true, auto_consent: true, created_from: 'orders' }],
    cs_conversations: [{ id: CONV, seg: 'customers', platform: 'whatsapp', channel: 'wa1', customer_id: CUST, external_id: '01012345678', status: 'جديدة', last_in_at: NOW }],
    cs_messages: [{ id: '00000000-0000-4000-8000-0000000007f1', conversation_id: CONV, kind: 'in', text: 'قبلها', created_at: '2026-12-13T09:00:00.000Z' }],
    orders: [{ id: ORDER.id, number: ORDER.number, customer_name: 'x', customer_phone: '01012345678', status: ORDER.status, confirm: ORDER.confirm, confirm_at: ORDER.confirm_at, deposit: ORDER.deposit, total: ORDER.total, placed_at: ORDER.placed_at }],
    order_items: [{ id: 1, order_id: ORDER.id, name: 'سلة خوص', qty: 1, status: 'تم الشحن للعميل', removed: false }],
    order_tracking: tracking, shipping_companies: [{ id: 'bosta', name: 'بوسطة', track_url: 'https://bosta.co/tracking-shipments?shipment-number={tracking}' }],
    ar_items: [{ id: SHIP, aud: 'customers', kind: 'ask', name: 'حالة الشحن', active: true, spec: { el: 'orders', d: 'ship', modes: [], keys: ['الشحنه فين'], keysEn: [], after: {},
      text: 'أوردرك {رقم_الأوردر} مع {شركة_الشحن}: {حالة_الشحن} — {رقم_التتبع} {لينك_التتبع}' } }],
  }, { rpc: { cs_secret_get: ({ p_name }: any) => (p_name === 'meta_wa' ? JSON.stringify({ token: 'wa-token-1', waba_id: '1', phone_id: '555' }) : null),
    ar_customer_orders: ({ p_customer }: any) => (p_customer === CUST ? [ORDER] : []) } });
  const fetchFn = async (url: string, init: RequestInit = {}) => {
    if (url.startsWith('https://graph.facebook.com/')) { graph.push(unsign(JSON.parse(String(init.body)))); return new Response('{"messages":[{"id":"wamid.' + graph.length + '"}]}', { status: 200, headers: { 'content-type': 'application/json' } }); }
    return new Response('{}', { status: 404 });
  };
  return { graph, deps: { env: {}, db, now: () => NOW, fetch: fetchFn as unknown as typeof fetch } };
}

Deno.test('«حالة الشحن»: the customer\'s own order — its stage, company, tracking number and the company\'s link', async () => {
  const { graph, deps } = setup([{ order_id: ORDER.id, company: 'bosta', tracking: '7845120369', stage: 'out', stage_at: '2026-12-13T07:00:00Z', started_at: '2026-12-10T10:00:00Z', finished_at: null }]);
  const r = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'الشحنه فين' });
  assertEquals([r.what, r.result], ['ask', 'sent']);
  assertEquals(String(graph[0].text.body), 'أوردرك #184001 مع بوسطة: خرجت للتوصيل — 7845120369 https://bosta.co/tracking-shipments?shipment-number=7845120369');
});

Deno.test('«حالة الشحن»: no shipment yet → the team (a variable with no value never goes out)', async () => {
  const { graph, deps } = setup([]);
  const r = await arInbound(deps as any, { conversationId: CONV, channel: 'wa1', text: 'الشحنه فين' });
  assertEquals([r.what, r.code], ['ask', 'no_data']); assert(!graph.some((g) => String(g.text?.body ?? '').includes('{')));
});

Deno.test('«حالة الشحن»: the words — never a link that is not https, a tracking number with other characters is dropped; the team\'s modes', () => {
  const x: any = orderVars({ number: '1', status: 'قيد الشحن' }, [], { ship: { stage: 'returned', company: 'بوسطة', tracking: '12', link: 'javascript:alert(1)', at: '2026-12-10T10:00:00Z' }, today: '2026-12-13' });
  assertEquals(x['حالة_الشحن'], SHIP_WORD.returned[0]); assertEquals(x['لينك_التتبع'], undefined); assertEquals(x['أيام_في_المرحلة'], '3 أيام');
  const spec = teamSpec('orders', 'ship'); assert(spec); assertEquals(spec.perm, 'orders.view');
  assertEquals(teamModeIn(spec, 'الشحنات اللي خرجت للتوصيل', null), 'out'); assertEquals(teamModeIn(spec, 'الشحنات الواقفة', null), 'stuck');
});
