// bosta-hook (shipping plan task 1): the token gates it; the call is a nudge — the state comes from Bosta's read with our key
import { assertEquals } from 'jsr:@std/assert@1';
import { handler } from './index.ts';
import { ENV, NOW, fakeDb, fakeWoo } from '../_test/fakes.ts';

const TOKEN = 'a'.repeat(64);
const KEY = 'bk_' + 'x'.repeat(30);
function setup(answer: unknown, more: Record<string, any> = {}) {
  const db = fakeDb({ order_tracking: [
    { order_id: 901, company: 'bosta', delivery_id: 'dA', tracking: '7001', stage: 'waiting', carrier_state: 'Pickup requested', finished_at: null },
    { order_id: 902, company: 'bosta', delivery_id: 'dB', tracking: '7002', stage: 'out', carrier_state: 'Out for delivery', finished_at: null },
  ] }, { rpc: { bosta_hook_matches: ({ candidate }: any) => candidate === TOKEN, app_secret_get: ({ p_name }: any) => (p_name === 'bosta' ? JSON.stringify({ key: KEY }) : null) } });
  const woo = fakeWoo({ 'POST /api/v2/deliveries/woocommerce-data': { status: 200, body: answer }, ...more });
  return { db, woo, deps: { env: ENV, fetch: woo.fetch, db, now: () => NOW } };
}
const post = (deps: any, t: string | null, body: unknown) => handler(new Request('https://fn.test/bosta-hook' + (t ? '?t=' + t : ''), { method: 'POST', body: JSON.stringify(body) }), deps);

Deno.test('bosta-hook: a wrong or missing token reads and writes nothing', async () => {
  const { db, woo, deps } = setup({ data: [] });
  assertEquals((await post(deps, null, { _id: 'dA' })).status, 404);
  assertEquals((await post(deps, 'b'.repeat(64), { _id: 'dA' })).status, 404);
  assertEquals((await handler(new Request('https://fn.test/bosta-hook?t=' + TOKEN), deps)).status, 404, 'GET');
  assertEquals(woo.calls.length, 0); assertEquals(db.rows('order_tracking_events').length, 0);
});

Deno.test('bosta-hook: the call names a delivery; the state is Bosta\'s read, not the call\'s word', async () => {
  const { db, woo, deps } = setup({ data: [{ _id: 'dB', trackingNumber: 7002, state: { value: 'Delivered' } }] });
  const r = await post(deps, TOKEN, { _id: 'dB', trackingNumber: 7002, state: 45, type: 'SEND', cod: 999 });
  assertEquals([r.status, (await r.json()).moved], [200, 1]);
  assertEquals(woo.calls[0].body, { deliveriesIds: ['dB'] });
  const row = db.rows('order_tracking').find((x: any) => x.order_id === 902);
  assertEquals([row.stage, row.carrier_state, typeof row.finished_at], ['delivered', 'Delivered', 'string']);
  assertEquals(db.rows('order_tracking').find((x: any) => x.order_id === 901).stage, 'waiting', 'the other one untouched');
  assertEquals(db.rows('order_tracking_events').map((e: any) => [e.order_id, e.source]), [[902, 'hook']]);
});

Deno.test('bosta-hook: a delivery that is not ours (or no id at all) changes nothing', async () => {
  const { db, woo, deps } = setup({ data: [] });
  assertEquals((await (await post(deps, TOKEN, { _id: 'zZ' })).json()).moved, 0);
  assertEquals((await (await post(deps, TOKEN, { hello: 1 })).json()).reason, 'no_delivery');
  assertEquals(woo.calls.length, 0); assertEquals(db.rows('order_tracking_events').length, 0);
});

// decision 34 (19 Dec): Bosta's call for a delivery it then drops from the read (terminated on Bosta's own page): its own GET says
// «Delivery not found» → «اتلغت», finished — from Bosta's answer to our key, never from the call
Deno.test('bosta-hook: a delivery the read drops is asked by its own GET — «Delivery not found» = terminated', async () => {
  const { db, woo, deps } = setup({ data: [] }, { 'GET /api/v2/deliveries/business/7001': { status: 400, body: { success: false, message: 'Delivery not found', errorCode: 1066 } } });
  const r = await post(deps, TOKEN, { _id: 'dA', state: 48 });
  assertEquals([r.status, (await r.json()).moved], [200, 1]);
  assertEquals(woo.calls.map((c: any) => c.method + ' ' + c.path), ['POST /api/v2/deliveries/woocommerce-data', 'GET /api/v2/deliveries/business/7001']);
  const row = db.rows('order_tracking').find((x: any) => x.order_id === 901);
  assertEquals([row.stage, row.carrier_state, typeof row.finished_at], ['cancelled', 'Terminated', 'string']);
  assertEquals(db.rows('order_tracking_events').map((e: any) => [e.order_id, e.stage, e.source]), [[901, 'cancelled', 'hook']]);
});
