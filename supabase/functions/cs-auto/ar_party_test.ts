// deno-lint-ignore-file no-explicit-any
// «الرد الآلي» phase 7 (the security review — docs/superpowers/plans/2026-12-06-autoreply-live.md decision 43): the person a thread answers
// is its number's now — a number two makers share, a member's phone moved to someone else, or a customer's WhatsApp thread moved to another
// customer answers nothing of anyone's own (ar_runs «party»); the thread's own number answers as before. No network.
import { assertEquals } from 'jsr:@std/assert@1';
import { arInbound, partyOk } from '../_shared/ar-run.ts';
import { fakeDb } from '../_test/fakes.ts';

const NOW = '2026-12-13T10:00:00.000Z';
const V = '00000000-0000-4000-8000-0000000006b1'; const V2 = '00000000-0000-4000-8000-0000000006b2';
const ME = '00000000-0000-4000-8000-0000000006a1'; const OTHER = '00000000-0000-4000-8000-0000000006a2';
const C1 = '00000000-0000-4000-8000-0000000006c1'; const C2 = '00000000-0000-4000-8000-0000000006c2';
const MCONV = '00000000-0000-4000-8000-0000000006d1';
const AR = { live: false, liveFor: ['makers'], from: '00:00', to: '23:59', dict: [], handoff: [], unk: { text: 'الفريق هيتواصل معاك', to: { makers: ['vendors_followup', 'all'] } } };
const conv = (x: any) => ({ id: MCONV, platform: 'whatsapp', status: 'مستنية ردنا', last_in_at: NOW, ...x });

function db(seed: any) {
  return fakeDb({ settings: [{ section: 'ar', data: AR }], cs_channels: [{ id: 'wa2', name: 'واتساب المبتكرين', audience: 'vendors', kind: 'qr', status: 'connected' }], notif_ext_out: [], ...seed }, { rpc: {} });
}
const deps = (d: any) => ({ env: {}, db: d, now: () => NOW, fetch: (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch }) as any;

Deno.test('phase 7: a maker — his own number answers; a number two makers share answers nothing («party»), the team reads it', async () => {
  const one = db({ vendors: [{ id: V, name: 'ورشة النول', phone: '01099900011' }, { id: V2, name: 'Clay', phone: '01055500000' }],
    cs_conversations: [conv({ seg: 'vendors', channel: 'wa2', vendor_id: V, external_id: '201099900011' })], ar_items: [] });
  assertEquals(await partyOk(deps(one), 'makers', one.rows('cs_conversations')[0]), true);
  const shared = db({ vendors: [{ id: V, name: 'ورشة النول', phone: '01099900011' }, { id: V2, name: 'Clay', phone: '0101', alt_phone: '+20 10 999 00011' }],
    cs_conversations: [conv({ seg: 'vendors', channel: 'wa2', vendor_id: V, external_id: '201099900011' })], ar_items: [] });
  const r = await arInbound(deps(shared), { conversationId: MCONV, channel: 'wa2', text: 'رصيدي كام' });
  assertEquals([r.what, r.result, r.code], ['scope', 'skipped', 'party']);
  assertEquals(shared.rows('ar_runs').map((x: any) => x.code), ['party']);
  assertEquals(shared.rows('cs_messages').filter((m: any) => m.kind === 'auto').length, 0, 'nothing sent');
  const archived = db({ vendors: [{ id: V, name: 'ورشة النول', phone: '01099900011' }, { id: V2, name: 'قديم', phone: '01099900011', archived_at: NOW }],
    cs_conversations: [conv({ seg: 'vendors', channel: 'wa2', vendor_id: V, external_id: '201099900011' })] });
  assertEquals(await partyOk(deps(archived), 'makers', archived.rows('cs_conversations')[0]), true, 'an archived maker is no one');
});

Deno.test('phase 7: a member — his phone now on him alone; changed to someone else = «party»; no member on the thread = the stranger\'s path', async () => {
  const c = conv({ seg: 'team', channel: 'wa4', member_id: ME, external_id: '201011112222' });
  const ok = db({ profiles: [{ id: ME, name: 'سارة', phone: '01011112222', status: 'active' }], cs_conversations: [c] });
  assertEquals(await partyOk(deps(ok), 'team', c), true);
  const moved = db({ profiles: [{ id: ME, name: 'سارة', phone: '01000000000', status: 'active' }, { id: OTHER, name: 'علي', phone: '01011112222', status: 'active' }], cs_conversations: [c] });
  assertEquals(await partyOk(deps(moved), 'team', c), false);
  const two = db({ profiles: [{ id: ME, name: 'سارة', phone: '01011112222', status: 'active' }, { id: OTHER, name: 'علي', phone: '+201011112222', status: 'active' }], cs_conversations: [c] });
  assertEquals(await partyOk(deps(two), 'team', c), false, 'two active members on one number');
  const left = db({ profiles: [{ id: ME, name: 'سارة', phone: '01011112222', status: 'active' }, { id: OTHER, name: 'علي', phone: '01011112222', status: 'suspended' }], cs_conversations: [c] });
  assertEquals(await partyOk(deps(left), 'team', c), true, 'a suspended member is no one');
  assertEquals(await partyOk(deps(ok), 'team', { ...c, member_id: null }), true);
});

Deno.test('phase 7: a customer on WhatsApp — his own number, the one merged into him or a contact of his; a thread moved to another customer = «party»', async () => {
  const c = conv({ seg: 'customers', channel: 'wa1', customer_id: C1, external_id: '01012345678' });
  const own = db({ cs_customers: [{ id: C1, phone: '01012345678', name: 'نهى' }], cs_contacts: [] });
  assertEquals(await partyOk(deps(own), 'customers', c), true);
  const merged = db({ cs_customers: [{ id: C2, phone: '01012345678', name: 'نهى', merged_into: C1 }, { id: C1, phone: '01000000001', name: 'نهى' }], cs_contacts: [] });
  assertEquals(await partyOk(deps(merged), 'customers', c), true);
  const contact = db({ cs_customers: [{ id: C1, phone: '01000000001', name: 'نهى' }], cs_contacts: [{ id: 1, customer_id: C1, platform: 'whatsapp', external_id: '01012345678' }] });
  assertEquals(await partyOk(deps(contact), 'customers', c), true);
  const moved = db({ cs_customers: [{ id: C2, phone: '01012345678', name: 'غيرها' }, { id: C1, phone: '01000000001', name: 'نهى' }], cs_contacts: [] });
  assertEquals(await partyOk(deps(moved), 'customers', c), false);
  assertEquals(await partyOk(deps(moved), 'customers', { ...c, channel: 'messenger', external_id: 'psid1' }), true, 'Messenger / Instagram: their contact\'s');
});
